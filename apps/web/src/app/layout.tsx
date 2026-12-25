import type { Metadata } from 'next';
import SearchOverlay from '@/components/client/SearchOverlay';
import { AUTHOR, SITE_DESCRIPTION, SITE_TITLE, SITE_URL } from '@/consts';
import './globals.css';

export const metadata: Metadata = {
	metadataBase: new URL(SITE_URL),
	title: { default: SITE_TITLE, template: `%s · ${SITE_TITLE}` },
	description: SITE_DESCRIPTION,
	authors: [{ name: AUTHOR }],
	icons: { icon: '/favicon.svg' },
	alternates: {
		canonical: '/',
		types: { 'application/rss+xml': [{ url: '/rss.xml', title: SITE_TITLE }] },
	},
	openGraph: {
		type: 'website',
		siteName: SITE_TITLE,
		locale: 'ko_KR',
		title: SITE_TITLE,
		description: SITE_DESCRIPTION,
		images: ['/og.png'],
	},
	twitter: { card: 'summary_large_image' },
};

/**
 * 다크 모드: CSS가 그려지기 전에 <html data-theme>를 세팅해 깜빡임을 막는다.
 * 저장된 값이 없으면 라이트(시스템 설정은 따르지 않는다). 토글은 ThemeToggle.
 */
const themeScript = `(()=>{let t;try{t=localStorage.getItem('theme')}catch(e){}
document.documentElement.dataset.theme=t==='dark'?'dark':'light'})()`;

export default function RootLayout({ children }: LayoutProps<'/'>) {
	return (
		<html lang="ko" data-theme="light" suppressHydrationWarning>
			<head>
				<script dangerouslySetInnerHTML={{ __html: themeScript }} />
			</head>
			<body>
				{children}
				<SearchOverlay />
			</body>
		</html>
	);
}
