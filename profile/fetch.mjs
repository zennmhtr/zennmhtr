import fs from 'node:fs';
import { PATHS, readConfig } from './lib/util.mjs';

const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log('GITHUB_TOKEN is not set, so nothing was fetched. profile/render.mjs will use sample data.');
  process.exit(0);
}
const { username } = readConfig();

async function gql(query, variables = {}) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-cards' },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`GitHub API ${res.status}: ${await res.text()}`);
  const json = await res.json();
  if (json.errors) throw new Error('GitHub API errors: ' + JSON.stringify(json.errors));
  return json.data;
}

const base = (await gql(`
  query($login:String!){ user(login:$login){
    login createdAt
    followers{ totalCount }
    pullRequests{ totalCount }
    issues{ totalCount }
    contributionsCollection{ contributionCalendar{ totalContributions weeks{ contributionDays{ date contributionCount } } } }
  } }`, { login: username })).user;

// commits: the API only answers one year at a time, so ask for every year since the account was created
const now = new Date();
const years = [];
for (let y = new Date(base.createdAt).getUTCFullYear(); y <= now.getUTCFullYear(); y++) years.push(y);
const aliases = years.map((y) => {
  const to = y === now.getUTCFullYear() ? now.toISOString() : `${y}-12-31T23:59:59Z`;
  return `y${y}: contributionsCollection(from:"${y}-01-01T00:00:00Z", to:"${to}"){ totalCommitContributions }`;
}).join('\n');
const byYear = (await gql(`query($login:String!){ user(login:$login){ ${aliases} } }`, { login: username })).user;
const commits = Object.values(byYear).reduce((s, v) => s + v.totalCommitContributions, 0);

// public, non-fork repos: count, stars and language sizes
let after = null, repos = 0, stars = 0;
const langs = new Map();
do {
  const page = (await gql(`
    query($login:String!,$after:String){ user(login:$login){
      repositories(ownerAffiliations:[OWNER], isFork:false, privacy:PUBLIC, first:100, after:$after){
        totalCount pageInfo{ hasNextPage endCursor }
        nodes{ stargazerCount languages(first:10, orderBy:{field:SIZE, direction:DESC}){ edges{ size node{ name color } } } }
      } } }`, { login: username, after })).user.repositories;
  repos = page.totalCount;
  for (const r of page.nodes) {
    stars += r.stargazerCount;
    for (const e of r.languages.edges) {
      const l = langs.get(e.node.name) || { name: e.node.name, color: e.node.color, size: 0 };
      l.size += e.size; langs.set(e.node.name, l);
    }
  }
  after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
} while (after);

// description, main language and topics of the repos listed in config.json (config.json values win when set)
const projects = {};
for (const pr of readConfig().projects) {
  const [owner, name] = new URL(pr.url).pathname.split('/').filter(Boolean);
  try {
    const r = (await gql(`query($o:String!,$n:String!){ repository(owner:$o, name:$n){ description primaryLanguage{ name } repositoryTopics(first:5){ nodes{ topic{ name } } } } }`, { o: owner, n: name })).repository;
    projects[pr.name] = { description: r.description || '', language: r.primaryLanguage?.name || '', topics: r.repositoryTopics.nodes.map((t) => t.topic.name) };
  } catch (e) { console.warn(`Could not read ${owner}/${name}: ${e.message}`); }
}

const out = {
  login: base.login,
  fetchedAt: now.toISOString(),
  totals: { commits, prs: base.pullRequests.totalCount, issues: base.issues.totalCount, stars, repos, followers: base.followers.totalCount },
  calendar: {
    total: base.contributionsCollection.contributionCalendar.totalContributions,
    weeks: base.contributionsCollection.contributionCalendar.weeks.map((w) => w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount }))),
  },
  projects,
  languages: [...langs.values()].sort((a, b) => b.size - a.size),
};
fs.mkdirSync(PATHS.dataDir, { recursive: true });
fs.writeFileSync(PATHS.data, JSON.stringify(out, null, 2));
console.log(`Saved profile/data/github.json: ${commits} commits, ${out.totals.prs} PRs, ${out.totals.issues} issues, ${stars} stars, ${repos} repos.`);
