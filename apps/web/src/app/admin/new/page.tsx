import { redirect } from 'next/navigation';
import PostEditor from '@/components/admin/PostEditor';
import { listPosts } from '@/lib/admin/github';
import { readSession } from '@/lib/admin/session';
import { suggestions } from '@/lib/admin/suggestions';

export const dynamic = 'force-dynamic';

export default async function NewPostPage() {
	const session = await readSession();
	if (!session) redirect('/admin/');

	return <PostEditor {...suggestions(await listPosts(session.token))} />;
}
