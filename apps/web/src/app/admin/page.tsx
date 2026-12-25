import PostList from '@/components/admin/PostList';
import { primary } from '@/components/admin/styles';
import { adminConfigured, ADMIN } from '@/lib/admin/config';
import { toForm } from '@/lib/admin/frontmatter';
import { listPosts } from '@/lib/admin/github';
import { readSession } from '@/lib/admin/session';

export const dynamic = 'force-dynamic';

const ERRORS: Record<string, string> = {
	unconfigured: '관리자 환경변수가 설정되지 않았습니다.',
	state: '로그인 요청이 만료되었습니다. 다시 시도하세요.',
	token: 'GitHub에서 토큰을 받지 못했습니다.',
	forbidden: '허용된 계정이 아닙니다.',
};

export default async function AdminPage({ searchParams }: PageProps<'/admin'>) {
	const { error, saved } = await searchParams;
	const session = await readSession();

	if (!session) {
		return (
			<main className="mx-auto max-w-md px-5 py-16">
				<h1 className="mb-2">글 관리</h1>
				<p className="mb-6 text-fg-muted">
					{ADMIN.login ? `${ADMIN.login} 계정만 들어올 수 있습니다.` : '관리자 계정이 설정되지 않았습니다.'}
				</p>
				{typeof error === 'string' && (
					<p className="mb-4 rounded-[var(--radius)] border border-border bg-bg-subtle px-3 py-2 text-[0.875rem]">
						{ERRORS[error] ?? '로그인에 실패했습니다.'}
					</p>
				)}
				{adminConfigured() ? (
					<a
						href="/api/admin/auth/login"
						className="inline-flex h-10 items-center rounded-[var(--radius)] border border-fg bg-fg px-5 font-medium text-bg hover:bg-accent hover:text-white hover:no-underline"
					>
						GitHub로 로그인
					</a>
				) : (
					<p className="text-[0.875rem] text-fg-muted">
						GITHUB_OAUTH_CLIENT_ID · GITHUB_OAUTH_CLIENT_SECRET · ADMIN_GITHUB_LOGIN · ADMIN_SESSION_SECRET를 설정해야
						합니다.
					</p>
				)}
			</main>
		);
	}

	const posts = (await listPosts(session.token)).map((file) => {
		const slug = file.name.replace(/\.md$/, '');
		const form = toForm(slug, file.text);
		return { slug, sha: file.sha, title: form.title || slug, date: form.pubDate, draft: form.draft };
	});
	const savedPost = posts.find((post) => post.slug === saved);

	return (
		<main className="mx-auto w-full max-w-[52rem] px-5 py-10">
			<header className="mb-8 flex flex-wrap items-center justify-between gap-3">
				<h1>글 관리</h1>
				<div className="flex items-center gap-4">
					<a href="/" className="text-[0.875rem] text-fg-muted hover:text-fg">
						블로그로
					</a>
					<form action="/api/admin/auth/logout" method="post">
						<button type="submit" className="cursor-pointer text-[0.875rem] text-fg-muted hover:text-fg">
							로그아웃
						</button>
					</form>
					<a href="/admin/new/" className={primary}>
						새 글 쓰기
					</a>
				</div>
			</header>

			{savedPost && (
				<p role="status" className="mb-8 rounded-[var(--radius)] bg-bg-subtle px-4 py-3 text-[0.9375rem]">
					{savedPost.draft
						? `"${savedPost.title}" 글을 초안으로 저장했습니다.`
						: `"${savedPost.title}" 글을 발행했습니다. 사이트에는 잠시 뒤에 나옵니다.`}
				</p>
			)}

			<PostList posts={posts} />
		</main>
	);
}
