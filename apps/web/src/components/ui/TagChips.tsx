/**
 * 태그 필터. 칩은 각 태그의 정적 페이지(/tags/<tag>/)로 간다.
 *
 * 사이드바에서는 상위 몇 개만 보여준다(글이 늘면 태그가 무한정 길어진다).
 * 나머지는 /tags 로 넘긴다. 지금 보고 있는 태그는 잘린 뒤쪽에 있어도 항상 보여준다.
 */
export default function TagChips({
	tags,
	total,
	active,
	limit,
}: {
	tags: { tag: string; count: number }[];
	total: number;
	active?: string;
	/** 없으면 전부 보여준다(/tags 페이지) */
	limit?: number;
}) {
	if (tags.length === 0) return null;

	const visible = limit ? tags.slice(0, limit) : tags;
	const activeTag = active ? tags.find((t) => t.tag === active) : undefined;
	const shown = activeTag && !visible.some((t) => t.tag === active) ? [...visible, activeTag] : visible;
	const hidden = tags.length - visible.length;

	// 칩 대신 "이름 … 개수" 텍스트 줄. 사이드바에서는 두 칸으로 흘러 칩보다 절반쯤 낮다.
	const item =
		'flex items-baseline justify-between gap-1.5 whitespace-nowrap text-[0.8125rem] leading-relaxed hover:no-underline';
	const on = 'font-semibold text-fg';
	const off = 'text-fg-muted hover:text-accent';
	const count = 'tabular-nums opacity-75';

	return (
		<div>
			{/* 제목은 사이드바(limit이 있을 때)에만. /tags 페이지는 h1이 이미 "태그"다 */}
			{limit && <p className="mb-2 hidden text-[0.8125rem] font-bold text-fg lg:block">태그</p>}
			{/* 모바일에서는 한 줄로 두고 옆으로 민다 */}
			<ul className="-mx-5 flex gap-x-4 overflow-x-auto px-5 lg:mx-0 lg:grid lg:grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] lg:gap-x-3 lg:overflow-visible lg:px-0">
				<li>
					<a href="/" aria-current={active ? undefined : 'page'} className={`${item} ${active ? off : on}`}>
						전체<span className={count}>{total}</span>
					</a>
				</li>
				{shown.map(({ tag, count: n }) => (
					<li key={tag}>
						<a
							href={`/tags/${tag}/`}
							aria-current={active === tag ? 'page' : undefined}
							className={`${item} ${active === tag ? on : off}`}
						>
							{tag}
							<span className={count}>{n}</span>
						</a>
					</li>
				))}
				{hidden > 0 && (
					<li className="lg:col-span-full lg:mt-2">
						<a
							href="/tags/"
							className="whitespace-nowrap text-[0.8125rem] leading-relaxed text-fg-muted underline decoration-border underline-offset-[0.2em] hover:text-fg"
						>
							태그 {hidden}개 더 보기
						</a>
					</li>
				)}
			</ul>
		</div>
	);
}
