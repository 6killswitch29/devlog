/** 관리자(글 편집기) 설정. 값이 없으면 편집기는 아예 동작하지 않는다. */
export const ADMIN = {
	/** 저장소 — 글 파일을 읽고 커밋할 곳 */
	owner: '6killswitch29',
	repo: 'devlog',
	/** 커밋할 브랜치. 기본은 프로덕션 브랜치이고, 시험용으로만 env로 바꾼다. */
	get branch() {
		return process.env.ADMIN_BRANCH ?? 'main';
	},
	/** 저장소 안에서의 글 디렉터리 */
	postsDir: 'apps/web/content/blog',
	/** 글에 넣은 사진. 사이트에서는 /images/<파일명> */
	imagesDir: 'apps/web/public/images',

	/** 이 GitHub 계정만 로그인할 수 있다. */
	get login() {
		return process.env.ADMIN_GITHUB_LOGIN ?? '';
	},
	get clientId() {
		return process.env.GITHUB_OAUTH_CLIENT_ID ?? '';
	},
	get clientSecret() {
		return process.env.GITHUB_OAUTH_CLIENT_SECRET ?? '';
	},
	get sessionSecret() {
		return process.env.ADMIN_SESSION_SECRET ?? '';
	},
} as const;

/**
 * 허용된 계정인지. GitHub 로그인 이름은 대소문자를 가리지 않으므로 비교는 반드시 여기를 거친다.
 * 콜백과 세션 검사가 서로 다르게 비교하면, 로그인은 되는데 바로 풀리는 무한 루프가 난다.
 */
export function isAdminLogin(login: string): boolean {
	return Boolean(ADMIN.login) && login.toLowerCase() === ADMIN.login.toLowerCase();
}

/** 필요한 환경변수가 다 있는지. 하나라도 없으면 로그인 화면에서 안내한다. */
export function adminConfigured(): boolean {
	return Boolean(ADMIN.login && ADMIN.clientId && ADMIN.clientSecret && ADMIN.sessionSecret);
}
