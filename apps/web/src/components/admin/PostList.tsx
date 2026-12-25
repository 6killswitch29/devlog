'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { listDrafts, removeDraft, type Draft } from '@/lib/admin/drafts';
import { button, primary } from './styles';

export interface PostRow {
	slug: string;
	sha: string;
	title: string;
	date: string;
	draft: boolean;
}

const action = 'cursor-pointer rounded-[var(--radius)] px-2.5 py-1.5 text-[0.875rem] text-fg hover:bg-bg-subtle hover:no-underline';

/** 쓰던 글(이 브라우저)과 저장소의 글을 나눠 보여준다. */
export default function PostList({ posts }: { posts: PostRow[] }) {
	const [drafts, setDrafts] = useState<Draft[]>([]);
	const [target, setTarget] = useState<{ title: string; draft?: Draft; post?: PostRow } | null>(null);
	const [error, setError] = useState('');
	const [deleting, setDeleting] = useState(false);
	const dialog = useRef<HTMLDialogElement>(null);

	useEffect(() => {
		const refresh = () => setDrafts(listDrafts());
		refresh();
		// 편집 화면에서 뒤로 돌아오면 브라우저가 옛 화면을 그대로 보여준다.
		window.addEventListener('pageshow', refresh);
		return () => window.removeEventListener('pageshow', refresh);
	}, []);

	function ask(next: NonNullable<typeof target>) {
		setTarget(next);
		setError('');
		dialog.current?.showModal();
	}

	async function confirmDelete() {
		if (target?.draft) {
			await removeDraft(target.draft);
			setDrafts(listDrafts());
			dialog.current?.close();
			return;
		}
		if (!target?.post) return;
		setDeleting(true);
		const { slug, sha } = target.post;
		const res = await fetch('/api/admin/save/', {
			method: 'DELETE',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ slug, sha }),
		}).catch(() => null);
		if (res?.ok) {
			location.href = '/admin/';
			return;
		}
		const data = (await res?.json().catch(() => null)) as { error?: string } | null;
		setError(data?.error ?? '연결할 수 없습니다. 다시 눌러 주세요.');
		setDeleting(false);
	}

	const groups: [string, PostRow[]][] = [
		['공개한 글', posts.filter((post) => !post.draft)],
		['공개하지 않은 글', posts.filter((post) => post.draft)],
	];

	return (
		<>
			{drafts.length > 0 && (
				<section className="mb-10">
					<h2 className="mb-1 text-[1rem]">쓰던 글 {drafts.length}편</h2>
					<p className="mb-3 text-[0.875rem] text-fg-muted">이 브라우저에만 있습니다. 발행하기 전에는 아무도 볼 수 없습니다.</p>
					<ul>
						{drafts.map((draft) => {
							const title = draft.form.title || '제목 없는 글';
							const href = draft.sha ? `/admin/edit/${draft.id}/` : `/admin/new/?draft=${draft.id}`;
							return (
								<Row
									key={draft.id}
									title={title}
									href={href}
									meta={`${new Date(draft.savedAt).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })}${draft.sha ? ', 발행한 글을 고치는 중' : ''}`}
								>
									<a href={href} className={action}>
										이어 쓰기
									</a>
									<button type="button" className={action} onClick={() => ask({ title, draft })}>
										버리기
									</button>
								</Row>
							);
						})}
					</ul>
				</section>
			)}

			{groups.map(
				([name, rows]) =>
					rows.length > 0 && (
						<section key={name} className="mb-10">
							<h2 className="mb-3 text-[1rem]">
								{name} {rows.length}편
							</h2>
							<ul>
								{rows.map((post) => (
									<Row key={post.slug} title={post.title} href={`/admin/edit/${post.slug}/`} meta={post.date.replaceAll('-', '.')}>
										<a href={`/admin/edit/${post.slug}/`} className={action}>
											수정
										</a>
										{!post.draft && (
											<a href={`/blog/${post.slug}/`} className={action}>
												사이트에서 보기
											</a>
										)}
										<button type="button" className={action} onClick={() => ask({ title: post.title, post })}>
											삭제
										</button>
									</Row>
								))}
							</ul>
						</section>
					),
			)}

			<dialog
				ref={dialog}
				aria-labelledby="delete-title"
				className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-[var(--radius)] bg-bg p-6 text-fg backdrop:bg-black/45"
			>
				<h2 id="delete-title" className="text-[1.25rem]">
					{target?.draft ? '쓰던 내용을 버릴까요?' : '이 글을 삭제할까요?'}
				</h2>
				<p className="mt-2 font-semibold">{target?.title}</p>
				<p className="mt-1 text-[0.9375rem] text-fg-muted">
					{target?.draft
						? target.draft.sha
							? '고치던 내용만 사라지고, 발행한 글은 그대로 남습니다.'
							: '되돌릴 수 없습니다.'
						: `${target?.post?.draft ? '저장소' : '사이트'}에서 사라집니다. GitHub 기록에는 남아 있어 되살릴 수 있습니다.`}
				</p>
				<p role="alert" className="mt-3 text-[0.9375rem] text-accent">
					{error}
				</p>
				<div className="mt-5 flex justify-end gap-2">
					<button type="button" disabled={deleting} onClick={() => dialog.current?.close()} className={button}>
						그대로 두기
					</button>
					<button type="button" disabled={deleting} onClick={() => void confirmDelete()} className={primary}>
						{target?.draft ? '버리기' : deleting ? '삭제하는 중' : '삭제'}
					</button>
				</div>
			</dialog>
		</>
	);
}

function Row({ title, href, meta, children }: { title: string; href: string; meta: string; children: ReactNode }) {
	return (
		<li className="flex flex-col gap-x-4 gap-y-1 border-t border-border py-3.5 sm:flex-row sm:items-center">
			<div className="min-w-0 flex-1">
				<a href={href} className="font-semibold text-fg hover:text-accent hover:no-underline">
					{title}
				</a>
				<p className="text-[0.875rem] text-fg-muted">{meta}</p>
			</div>
			<div className="-ml-2.5 flex shrink-0 sm:ml-0">{children}</div>
		</li>
	);
}
