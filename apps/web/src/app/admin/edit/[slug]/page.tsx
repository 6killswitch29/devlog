import { notFound, redirect } from 'next/navigation';
import PostEditor from '@/components/admin/PostEditor';
import { toForm } from '@/lib/admin/frontmatter';
import { listPosts } from '@/lib/admin/github';
import { readSession } from '@/lib/admin/session';
import { suggestions } from '@/lib/admin/suggestions';

export const dynamic = 'force-dynamic';

export default async function EditPostPage({ params }: PageProps<'/admin/edit/[slug]'>) {
	const session = await readSession();
	if (!session) redirect('/admin/');

	const { slug } = await params;
	const files = await listPosts(session.token);
	const file = files.find((item) => item.name === `${slug}.md`);
	if (!file) notFound();

	return <PostEditor post={{ form: toForm(slug, file.text), sha: file.sha }} {...suggestions(files)} />;
}
