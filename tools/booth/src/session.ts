import { instrumentCommand } from './agent.js';
import type { Booth, Target } from './config.js';
import { runExec, runTmux, runTmuxOrThrow } from './docker.js';

export interface SessionInfo {
  target: string;
  service: string;
  /** tmux が持っているセッション名。booth 名とは `.` の扱いで食い違いうる。 */
  name: string;
  /** ペインの作業ディレクトリ。booth を名前ではなく場所で引き当てるのに使う。 */
  workdir: string;
  created: Date;
  windows: number;
  attached: boolean;
  command: string;
  /** 端末のタイトル。agy の状態はここに出る (agent.ts を参照)。 */
  title: string;
}

const LIST_FORMAT = '#{session_name}\t#{session_created}\t#{session_windows}\t#{session_attached}';
const PANE_FORMAT = '#{session_name}\t#{pane_current_path}\t#{pane_current_command}\t#{pane_title}';

/**
 * tmux のターゲット指定。以下すべて booth 名ではなく Booth.session を渡すこと。
 * `=` は完全一致、末尾の `:` はセッション内の現在のウィンドウという意味。
 */
function paneTarget(session: string): string {
  return `=${session}:`;
}

export function hasSession(target: Target, session: string): boolean {
  // has-session はセッションが無いと exit 1 になる。tmux サーバ未起動でも同様。
  return runTmux(target, ['has-session', '-t', `=${session}`]).status === 0;
}

/** tmux の -c は存在しないディレクトリを渡されると黙って無視されるので先に確かめる。 */
export function directoryExists(target: Target, dir: string): boolean {
  return runExec(target, ['test', '-d', dir]).status === 0;
}

/**
 * tmux セッションを detached で作り、その中で booth のコマンドを起動する。
 * command は launchCommand() が組み立てたものを渡す。
 */
export function createSession(booth: Booth, command: string[]): void {
  runTmuxOrThrow(booth.target, [
    'new-session',
    '-d',
    '-s',
    booth.session,
    '-c',
    booth.workdir,
    ...instrumentCommand(command),
  ]);
}

export function listSessions(target: Target): SessionInfo[] {
  const listed = runTmux(target, ['list-sessions', '-F', LIST_FORMAT]);
  // セッションが1つも無いときの `no server running` は空リストとして扱う。
  if (listed.status !== 0) return [];

  const panes = new Map<string, { workdir: string; command: string; title: string }>();
  const paneResult = runTmux(target, ['list-panes', '-a', '-F', PANE_FORMAT]);
  if (paneResult.status === 0) {
    for (const line of splitLines(paneResult.stdout)) {
      const [session, workdir, command, title] = line.split('\t');
      if (session && command && !panes.has(session)) {
        panes.set(session, { workdir: workdir ?? '', command, title: title ?? '' });
      }
    }
  }

  return splitLines(listed.stdout).map((line) => {
    const [name, created, windows, attached] = line.split('\t');
    const pane = panes.get(name ?? '');
    return {
      target: target.name,
      service: target.service,
      name: name ?? '',
      workdir: pane?.workdir ?? '',
      created: new Date(Number(created) * 1000),
      windows: Number(windows) || 0,
      attached: attached === '1',
      command: pane?.command ?? '-',
      title: pane?.title ?? '',
    };
  });
}

/** テキストを1行として送る。キー名として解釈されないよう -l を使う。 */
export function sendText(target: Target, session: string, text: string, enter: boolean, delayMs: number): void {
  runTmuxOrThrow(target, ['send-keys', '-t', paneTarget(session), '-l', '--', text]);
  if (!enter) return;
  // TUI が入力を取り込む前に Enter が届くと取りこぼすので少し待つ。
  sleepSync(delayMs);
  runTmuxOrThrow(target, ['send-keys', '-t', paneTarget(session), 'Enter']);
}

/**
 * tmux のキー名 (Enter, Escape, Up, C-c …) をそのまま送る。
 * ダイアログは選択肢の操作が要るため、テキスト送信では答えられない。
 */
export function sendKeys(target: Target, session: string, keys: string[]): void {
  runTmuxOrThrow(target, ['send-keys', '-t', paneTarget(session), ...keys]);
}

export function capturePane(target: Target, session: string, lines: number): string {
  const out = runTmuxOrThrow(target, [
    'capture-pane',
    '-p',
    '-t',
    paneTarget(session),
    '-S',
    `-${lines}`,
  ]);
  // ペイン下端の空行までは読んでも仕方ないので落とす。
  return `${out.replace(/\s+$/, '')}\n`;
}

/** 端末のタイトル。取れなければ空文字。 */
export function paneTitle(target: Target, session: string): string {
  const result = runTmux(target, ['display-message', '-p', '-t', paneTarget(session), '#{pane_title}']);
  return result.status === 0 ? result.stdout.trim() : '';
}

export function killSession(target: Target, session: string): void {
  runTmuxOrThrow(target, ['kill-session', '-t', `=${session}`]);
}

export function sleepSync(ms: number): void {
  if (ms <= 0) return;
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function splitLines(out: string): string[] {
  return out.split('\n').map((l) => l.trimEnd()).filter((l) => l.length > 0);
}

/** 既に消えているセッションを kill しても失敗にはしない。 */
export function killSessionSafe(target: Target, session: string): void {
  if (!hasSession(target, session)) return;
  killSession(target, session);
}
