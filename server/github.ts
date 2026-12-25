/**
 * GitHub repo metadata parsing (public API, no token required).
 * Falls back to null on any failure so callers can offer manual input.
 */

export type ParsedRepo = {
  fullName: string;
  primaryLang: string | null;
  langRatio: Record<string, number>;
  lastCommitAt: Date | null;
  todoCount: number;
  licenseType: string | null;
  issueCount: number;
  readmeSnippet: string | null;
  ogImage: string | null;
};

const GH_HEADERS: Record<string, string> = {
  Accept: "application/vnd.github+json",
  "User-Agent": "gitbay-app",
  ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
};

export function parseRepoFullName(url: string): string | null {
  try {
    const u = new URL(url);
    if (!/github\.com$/.test(u.hostname)) return null;
    const parts = u.pathname.replace(/^\/|\/$/g, "").split("/");
    if (parts.length < 2) return null;
    const owner = parts[0];
    const repo = parts[1].replace(/\.git$/, "");
    if (!owner || !repo) return null;
    return `${owner}/${repo}`;
  } catch {
    return null;
  }
}

async function ghFetch(path: string): Promise<unknown> {
  const res = await fetch(`https://api.github.com${path}`, { headers: GH_HEADERS });
  if (!res.ok) throw new Error(`GitHub API ${res.status}`);
  return res.json();
}

export async function parseGitHubRepo(url: string): Promise<ParsedRepo | null> {
  const fullName = parseRepoFullName(url);
  if (!fullName) return null;
  const [owner, repo] = fullName.split("/");
  try {
    const [repoInfo, langs, commits, issues] = await Promise.all([
      ghFetch(`/repos/${owner}/${repo}`) as Promise<{
        language?: string | null;
        license?: { spdx_id?: string } | null;
        open_issues_count?: number;
        pushed_at?: string;
        default_branch?: string;
      }>,
      ghFetch(`/repos/${owner}/${repo}/languages`) as Promise<Record<string, number>>,
      ghFetch(`/repos/${owner}/${repo}/commits?per_page=1`) as Promise<
        Array<{ commit?: { committer?: { date?: string } } }>
      >,
      ghFetch(`/repos/${owner}/${repo}/issues?state=open&per_page=100`) as Promise<unknown[]>,
    ]);

    const total = Object.values(langs).reduce((a, b) => a + b, 0) || 1;
    const langRatio: Record<string, number> = {};
    for (const [k, v] of Object.entries(langs)) {
      langRatio[k] = Math.round((v / total) * 1000) / 10;
    }

    let readmeSnippet: string | null = null;
    let todoCount = 0;
    try {
      const readme = (await ghFetch(`/repos/${owner}/${repo}/readme`)) as {
        content?: string;
        encoding?: string;
      };
      if (readme.content) {
        const raw =
          readme.encoding === "base64"
            ? Buffer.from(readme.content.replace(/\n/g, ""), "base64").toString("utf-8")
            : readme.content;
        readmeSnippet = raw.slice(0, 4000);
        todoCount = (raw.match(/TODO|FIXME/g) ?? []).length;
      }
    } catch {
      // README optional
    }

    const lastCommitDate = commits?.[0]?.commit?.committer?.date;
    return {
      fullName,
      primaryLang: repoInfo.language ?? null,
      langRatio,
      lastCommitAt: lastCommitDate ? new Date(lastCommitDate) : repoInfo.pushed_at ? new Date(repoInfo.pushed_at) : null,
      todoCount,
      licenseType: repoInfo.license?.spdx_id ?? null,
      issueCount: repoInfo.open_issues_count ?? (Array.isArray(issues) ? issues.length : 0),
      readmeSnippet,
      ogImage: `https://opengraph.githubassets.com/1/${owner}/${repo}`,
    };
  } catch {
    return null;
  }
}

/** Secret patterns masked in chat messages (global flag so replace works). */
export const SECRET_PATTERNS: RegExp[] = [
  /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]{20,}\b/g,
  /\bsk-[A-Za-z0-9\-_]{20,}\b/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\bAIza[0-9A-Za-z\-_]{30,}\b/g,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g,
  /\beyJ[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\b/g,
  /\b[A-Za-z0-9_\-]{32,}\b(?=[^\n]*?(?:api[_-]?key|secret|token|password|passwd|pwd)\s*[:=])/gi,
  /((?:api[_-]?key|secret|token|password|passwd|pwd)\s*[:=]\s*)[^\s"']+/gi,
];
