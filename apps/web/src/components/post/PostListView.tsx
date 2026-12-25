'use client';

import { useMemo, useState } from 'react';
import type { PostSummary } from '@/lib/posts';

type Order = 'newest' | 'oldest';

const ORDER_LABEL: Record<Order, string> = { newest: '최신순', oldest: '오래된순' };

/** 글 목록 화면. 정렬 토글만 클라이언트 상태고, 목록 자체는 서버에서 받아온 그대로다. */
export default function PostListView({
	posts,
	title = '글',
	lede,
}: {
	posts: PostSummary[];
	title?: string;
	/** 제목 아래 "…N편" 앞에 붙는 한 줄 */
	lede?: string;
}) {
	const [order, setOrder] = useState<Order>('newest');
	// posts는 최신순으로 들어온다.
	const sorted = useMemo(() => (order === 'newest' ? posts : [...posts].reverse()), [posts, order]);

	return (
		<section>
			<header className="mb-6 flex items-end justify-between gap-4">
				<div>
					<h1>{title}</h1>
					<p className="mt-1 text-[0.9375rem] text-fg-muted">
						{lede && `${lede} `}
						{posts.length}편
					</p>
				</div>
				{posts.length > 1 && (
					<div role="group" aria-label="정렬" className="flex shrink-0 gap-3 text-[0.8125rem]">
						{(Object.keys(ORDER_LABEL) as Order[]).map((o) => (
							<button
								key={o}
								type="button"
								aria-pressed={order === o}
								onClick={() => setOrder(o)}
								className={order === o ? 'font-bold text-fg' : 'text-fg-muted hover:text-fg'}
							>
								{ORDER_LABEL[o]}
							</button>
						))}
					</div>
				)}
			</header>

			{sorted.length === 0 ? (
				<p className="text-fg-muted">아직 글이 없습니다.</p>
			) : (
				<ul>
					{sorted.map((post) => (
						<li key={post.id} className="border-t border-border first:border-t-0">
							<a href={post.url} className="group block py-5 hover:no-underline">
								{/* 제목 앞에는 언제·얼마나·어느 연재만. 태그는 설명 뒤로 */}
								<p className="mb-1 flex flex-wrap gap-x-3 gap-y-1 text-[0.8125rem] leading-normal tabular-nums text-fg-muted">
									<time dateTime={post.date}>{post.date.replaceAll('-', '.')}</time>
									<span>{post.minutes}분</span>
									{post.series && (
										<span className="text-accent">
											{post.series.name} {post.series.index}/{post.series.total}
										</span>
									)}
									{post.draft && <span className="font-semibold text-fg">초안</span>}
								</p>
								<h2 className="text-[1.1875rem] leading-snug text-fg group-hover:text-accent">{post.title}</h2>
								<p className="mt-1 text-[0.9375rem] leading-relaxed text-fg-muted">{post.description}</p>
								<p className="mt-1.5 text-[0.8125rem] leading-normal text-fg-muted">
									{post.tags.map((tag) => `#${tag}`).join(' ')}
								</p>
							</a>
						</li>
					))}
				</ul>
			)}
		</section>
	);
}
