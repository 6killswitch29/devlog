import type { PostSummary } from '@/lib/posts';

/** 사이드바의 시리즈 목차. 연재 순번과 현재 글 표시. */
export default function SeriesNav({ name, posts, currentId }: { name: string; posts: PostSummary[]; currentId: string }) {
	if (posts.length < 2) return null;

	const current = posts.findIndex((post) => post.id === currentId) + 1;

	return (
		<nav aria-label="시리즈">
			<p className="mb-2 text-[0.8125rem] font-bold text-fg">
				{name}{' '}
				<span className="font-normal text-fg-muted">
					{posts.length}편 중 {current}편
				</span>
			</p>
			<ol className="flex flex-col gap-1.5 text-[0.8125rem] leading-snug">
				{posts.map((post, i) => {
					const isCurrent = post.id === currentId;
					return (
						<li key={post.id} className="flex gap-2">
							<span className="tabular-nums text-fg-muted">{i + 1}</span>
							{isCurrent ? (
								<span aria-current="page" className="font-semibold text-fg">
									{post.title}
								</span>
							) : (
								<a href={post.url} className="text-fg-muted hover:text-fg hover:no-underline">
									{post.title}
								</a>
							)}
						</li>
					);
				})}
			</ol>
		</nav>
	);
}
