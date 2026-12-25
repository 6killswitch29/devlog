import type { PostSummary } from '@/lib/posts';

/** 글 하단 이전/다음. 이전 글 = 더 오래된 글, 다음 글 = 더 새로운 글. */
export default function PostNav({ older, newer }: { older?: PostSummary; newer?: PostSummary }) {
	if (!older && !newer) return null;

	const link = 'group flex flex-col gap-0.5 py-3 hover:no-underline';
	const title = 'text-[0.9375rem] font-semibold leading-snug text-fg group-hover:text-accent';

	return (
		<nav aria-label="이전/다음 글" className="mt-12 grid gap-x-4 border-t border-border pt-4 sm:grid-cols-2">
			{older ? (
				<a href={older.url} className={link}>
					<span className="text-[0.8125rem] text-fg-muted">이전 글</span>
					<span className={title}>{older.title}</span>
				</a>
			) : (
				<span />
			)}
			{newer && (
				<a href={newer.url} className={`${link} sm:text-right`}>
					<span className="text-[0.8125rem] text-fg-muted">다음 글</span>
					<span className={title}>{newer.title}</span>
				</a>
			)}
		</nav>
	);
}
