'use client';

import { useEffect, useState } from 'react';
import type { TocItem } from '@/lib/toc';

/** 글 사이드바의 목차. 스크롤에 따라 현재 위치를 굵게 표시한다. */
export default function Toc({ items }: { items: TocItem[] }) {
	const [active, setActive] = useState<string>(items[0]?.slug ?? '');

	useEffect(() => {
		const headings = items
			.map((item) => document.getElementById(item.slug))
			.filter((el): el is HTMLElement => Boolean(el));
		if (headings.length === 0) return;

		// 화면 위쪽 1/3 지점을 지난 제목 중 마지막 것을 현재 위치로 본다.
		// 제목을 한 번에 건너뛰어도 맞도록 스크롤할 때마다 위치를 다시 잰다.
		const update = () => {
			const line = window.innerHeight / 3;
			// 글 끝에서는 마지막 제목이 그 지점까지 올라오지 못하므로 따로 본다.
			const atEnd = window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
			const current = atEnd
				? headings.at(-1)
				: headings.findLast((heading) => heading.getBoundingClientRect().top <= line);
			setActive((current ?? headings[0]).id);
		};
		update();
		window.addEventListener('scroll', update, { passive: true });
		window.addEventListener('resize', update);
		return () => {
			window.removeEventListener('scroll', update);
			window.removeEventListener('resize', update);
		};
	}, [items]);

	if (items.length === 0) return null;

	return (
		<nav aria-label="목차">
			<p className="mb-2 text-[0.8125rem] font-bold text-fg">이 글의 목차</p>
			<ul className="flex flex-col gap-1.5 text-[0.8125rem] leading-snug">
				{items.map((item) => (
					<li key={item.slug} className={item.depth === 3 ? 'pl-3' : undefined}>
						<a
							href={`#${item.slug}`}
							aria-current={active === item.slug ? 'location' : undefined}
							className={
								active === item.slug ? 'font-semibold text-fg hover:no-underline' : 'text-fg-muted hover:text-fg hover:no-underline'
							}
						>
							{item.text}
						</a>
					</li>
				))}
			</ul>
		</nav>
	);
}
