import { createHash } from 'node:crypto';
import { ADMIN } from './config';

const API = 'https://api.github.com';

/** 호출한 쪽이 404·409를 구분할 수 있게 상태 코드를 남긴다. */
export class GitHubError extends Error {
	constructor(
		readonly status: number,
		message: string,
	) {
		super(message);
	}
}

async function gh(token: string, path: string, init?: RequestInit) {
	const res = await fetch(`${API}${path}`, {
		...init,
		headers: {
			Authorization: `Bearer ${token}`,
			Accept: 'application/vnd.github+json',
			'X-GitHub-Api-Version': '2022-11-28',
			...(init?.body ? { 'Content-Type': 'application/json' } : {}),
			...init?.headers,
		},
		cache: 'no-store',
	});
	if (!res.ok) {
		const body = await res.text();
		throw new GitHubError(res.status, `GitHub API ${res.status}: ${body.slice(0, 300)}`);
	}
	return res.json();
}

const repo = `/repos/${ADMIN.owner}/${ADMIN.repo}`;

export interface RepoFile {
	name: string;
	sha: string;
	text: string;
}

/** 글 파일 전부를 내용까지 한 번에 읽는다(파일마다 요청하지 않으려고 GraphQL을 쓴다). 최신 파일명이 위로. */
export async function listPosts(token: string): Promise<RepoFile[]> {
	const { data } = (await gh(token, '/graphql', {
		method: 'POST',
		body: JSON.stringify({
			query: `query($owner: String!, $repo: String!, $dir: String!) {
				repository(owner: $owner, name: $repo) {
					object(expression: $dir) {
						... on Tree { entries { name oid object { ... on Blob { text } } } }
					}
				}
			}`,
			variables: { owner: ADMIN.owner, repo: ADMIN.repo, dir: `${ADMIN.branch}:${ADMIN.postsDir}` },
		}),
	})) as {
		data?: { repository?: { object?: { entries?: { name: string; oid: string; object: { text?: string } }[] } } };
	};
	// GraphQL은 실패해도 200을 준다. 빈 목록으로 보이면 글이 사라진 것처럼 보이므로 오류로 알린다.
	const entries = data?.repository?.object?.entries;
	if (!entries) throw new Error('GitHub에서 글 목록을 읽지 못했습니다.');

	return entries
		.filter((entry) => entry.name.endsWith('.md'))
		.map((entry) => ({ name: entry.name, sha: entry.oid, text: entry.object.text ?? '' }))
		.sort((a, b) => b.name.localeCompare(a.name));
}

/** 파일 하나를 읽는다. sha는 저장할 때 그대로 돌려줘야 덮어쓰기 충돌을 막는다. */
export async function getFile(
	token: string,
	path: string,
	ref: string = ADMIN.branch,
): Promise<{ text: string; sha: string }> {
	const data = (await gh(token, `${repo}/contents/${path}?ref=${ref}`)) as {
		content: string;
		encoding: string;
		sha: string;
	};
	if (data.encoding !== 'base64') throw new Error(`예상 못 한 인코딩: ${data.encoding}`);
	return { text: Buffer.from(data.content, 'base64').toString('utf8'), sha: data.sha };
}

/** 사진 하나를 저장소에 올린다. 커밋에 넣기 전까지는 어디에도 보이지 않는다. */
export async function createBlob(token: string, bytes: Uint8Array): Promise<string> {
	const data = (await gh(token, `${repo}/git/blobs`, {
		method: 'POST',
		body: JSON.stringify({ content: Buffer.from(bytes).toString('base64'), encoding: 'base64' }),
	})) as { sha: string };
	return data.sha;
}

/**
 * 글과 사진을 **커밋 하나**로 올린다. 따로 커밋하면 배포가 여러 번 돌고 중간 상태가 공개된다.
 * sha가 없으면 새 글, 있으면 수정. 그 사이 파일이 바뀌었으면 409로 멈춘다.
 * 커밋은 로그인한 사용자의 토큰으로 하므로 본인 이름으로 남는다.
 */
export async function commitPost(
	token: string,
	post: { path: string; text: string; sha?: string; message: string; images: { path: string; sha: string }[] },
): Promise<void> {
	const ref = (await gh(token, `${repo}/git/ref/heads/${ADMIN.branch}`)) as { object: { sha: string } };
	const head = ref.object.sha;

	const current = await getFile(token, post.path, head).catch((error) => {
		if (error instanceof GitHubError && error.status === 404) return null;
		throw error;
	});
	if (current?.sha !== post.sha) {
		// 응답이 끊겨 다시 누른 경우: 이미 같은 내용이 올라가 있으면 성공이다.
		if (current?.sha === blobSha(post.text)) return;
		throw new GitHubError(409, 'conflict');
	}

	const base = (await gh(token, `${repo}/git/commits/${head}`)) as { tree: { sha: string } };
	const file = { mode: '100644', type: 'blob' };
	const tree = (await gh(token, `${repo}/git/trees`, {
		method: 'POST',
		body: JSON.stringify({
			base_tree: base.tree.sha,
			tree: [
				{ ...file, path: post.path, content: post.text },
				...post.images.map((image) => ({ ...file, path: image.path, sha: image.sha })),
			],
		}),
	})) as { sha: string };
	const commit = (await gh(token, `${repo}/git/commits`, {
		method: 'POST',
		body: JSON.stringify({ message: post.message, tree: tree.sha, parents: [head] }),
	})) as { sha: string };
	// force를 쓰지 않으므로 그 사이 다른 커밋이 올라왔으면 422로 거절된다.
	await gh(token, `${repo}/git/refs/heads/${ADMIN.branch}`, {
		method: 'PATCH',
		body: JSON.stringify({ sha: commit.sha }),
	});
}

/** git이 파일에 붙이는 sha */
function blobSha(text: string): string {
	return createHash('sha1').update(`blob ${Buffer.byteLength(text)}\0${text}`).digest('hex');
}

export async function deleteFile(token: string, path: string, sha: string, message: string): Promise<void> {
	await gh(token, `${repo}/contents/${path}`, {
		method: 'DELETE',
		body: JSON.stringify({ message, sha, branch: ADMIN.branch }),
	});
}

/** 로그인한 GitHub 사용자 확인 */
export async function getViewer(token: string): Promise<{ login: string }> {
	return (await gh(token, '/user')) as { login: string };
}
