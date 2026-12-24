/**
 * booth が起こす AI エージェントの違いを吸収する。
 *
 * どのエージェントかはコマンドの実行ファイル名で決める。設定に別の項目を設けると、
 * command と食い違ったときにどちらを信じるかという問題が増えるだけになる。
 */
export type AgentKind = 'claude' | 'antigravity';

export function agentKind(command: string[]): AgentKind | undefined {
  switch ((command[0] ?? '').split('/').pop()) {
    case 'claude':
      return 'claude';
    case 'agy':
      return 'antigravity';
    default:
      return undefined;
  }
}

/**
 * agy には `claude agents --json` にあたる問い合わせ口が無い。代わりに、状態が
 * 変わるたびに JSON を渡して呼ばれる title スクリプトを使い、状態を端末の
 * タイトルへ書かせて tmux の pane_title から読む。
 *
 * JSON の文字列値の中では引用符が \" になるので、会話のタイトルなどに同じ綴りが
 * 含まれていても、このパターンには一致しない。
 */
const TITLE_SCRIPT = [
  'd=$(cat)',
  `s=$(printf %s "$d" | sed -n 's/.*"agent_state": *"\\([a-z_]*\\)".*/\\1/p')`,
  `case "$d" in *'"tool_confirmation_pending":true'*) c=+confirm;; *) c=;; esac`,
  `printf 'booth-agy=%s%s' "$s" "$c"`,
].join('; ');

const TITLE_PATTERN = /^(.*)booth-agy=([a-z_]*)(\+confirm)?/;

/** 利用者が --settings を渡しているか。agy は 1 つしか受けないので、重ねて足さない。 */
export function hasOwnSettings(command: string[]): boolean {
  return command.some((arg) => /^--?settings(=|$)/.test(arg));
}

/**
 * tmux に渡す直前の argv に、状態を読むための引数を足す。
 * --settings はそのセッション限りで保存されないため、利用者の settings.json は変わらない。
 */
export function instrumentCommand(command: string[]): string[] {
  const [executable, ...rest] = command;
  if (executable === undefined || agentKind(command) !== 'antigravity' || hasOwnSettings(command)) {
    return command;
  }
  const settings = JSON.stringify({ title: { type: 'command', command: TITLE_SCRIPT } });
  return [executable, '--settings', settings, ...rest];
}

export interface AntigravityState {
  /** false なら、ログインや信頼の承認が済んでおらず、まだ入力を受け付けない。 */
  ready: boolean;
  /** claude と同じ語彙 (idle / busy / waiting) に揃えたもの。error は agy 固有。 */
  status: string;
  waitingFor?: string;
}

/** pane_title から状態を読む。booth が仕込んだ印が無ければ undefined。 */
export function parseAntigravityTitle(title: string): AntigravityState | undefined {
  const match = TITLE_PATTERN.exec(title);
  if (!match) return undefined;
  const [, prefix = '', state = '', confirm] = match;

  if (state === '' || state === 'authenticating' || state === 'initializing') {
    return { ready: false, status: 'starting' };
  }
  if (confirm) return { ready: true, status: 'waiting', waitingFor: 'permission prompt' };
  // 質問への回答待ちなどは JSON に現れない。agy は人の操作が要るとき、
  // スクリプトの出力の前に「⚑ 1 needs you · 」を自分で付けるので、それで見分ける。
  if (/\bneeds? you\b/.test(prefix)) return { ready: true, status: 'waiting', waitingFor: 'input needed' };
  if (state === 'idle' || state === 'error') return { ready: true, status: state };
  return { ready: true, status: 'busy' };
}

export type Blocked = 'login' | 'onboarding' | 'trust';

/** 起動しきらない理由を画面の文言から判定する。次の一手を示すためだけに使う。 */
export function diagnoseAntigravityPane(pane: string): Blocked | undefined {
  if (/not signed in|Select login method/i.test(pane)) return 'login';
  if (/Do you trust the contents/i.test(pane)) return 'trust';
  if (/Choose your color scheme|Terms of Service & Data Use/i.test(pane)) return 'onboarding';
  return undefined;
}
