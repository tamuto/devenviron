import fs from 'fs';
import os from 'os';
import path from 'path';
import { parse as parseToml } from 'smol-toml';

/**
 * docker compose exec の実行先。
 * service は {name} を含められる。プロジェクトごとにサービスを分けている compose なら
 * service = "{name}"、1つのコンテナに全 booth を同居させるなら固定名を書く。
 */
export interface Target {
  name: string;
  /**
   * compose_file に書かれた場所 (絶対パス化済み)。ファイルなら -f で渡す。
   * フォルダなら --project-directory で渡し、どのファイルを読むかは docker compose に任せる
   * (compose.yaml / compose.yml / docker-compose.yaml / docker-compose.yml と override)。
   */
  composeFile: string;
  /** composeFile がフォルダを指しているか。 */
  composeIsDir: boolean;
  /** {name} 展開後のサービス名。 */
  service: string;
  /** 設定に書かれたままのサービス名。{name} を含みうる。 */
  serviceTemplate: string;
  /** docker compose -p の値。省略時は compose_file のディレクトリ名が使われる。 */
  project?: string;
  /** このターゲットで起こすコマンド。コンテナごとに入っているエージェントが違うときに書く。 */
  command?: string[];
  /** このターゲットでの会話の引き継ぎの既定。 */
  continue?: boolean;
}

/** tmux セッション1つ分の定義。booth 名 = フォルダ名。tmux 側の名前は session。 */
export interface Booth {
  name: string;
  /** tmux に渡すセッション名。sessionName() が作る。 */
  session: string;
  target: Target;
  /** tmux に渡す argv。{name} / {workdir} は展開済み。--continue はまだ付いていない。 */
  command: string[];
  workdir: string;
  /** 起動時に前回の会話を引き継ぐか。 */
  continueSession: boolean;
}

/** 実際に tmux へ渡す argv と、それが会話の引き継ぎ付きかどうか。 */
export interface Launch {
  command: string[];
  /** --continue を足した場合だけ true。初回起動の取りこぼしを拾うのに使う。 */
  resuming: boolean;
}

export interface Config {
  path: string;
  workspacesRoot: string;
  defaultTarget?: string;
  defaultCommand: string[];
  defaultContinue: boolean;
  targets: Map<string, Target>;
  booths: Map<string, BoothSpec>;
}

interface BoothSpec {
  target?: string;
  command?: string[];
  workdir?: string;
  continue?: boolean;
}

const DEFAULT_WORKSPACES_ROOT = '/workspaces';
const DEFAULT_COMMAND = ['claude', '--remote-control', '{name}'];
const DEFAULT_CONTINUE = true;

/** 既にコマンド側で会話の引き継ぎを指定していれば、booth は重ねて足さない。 */
const CONTINUE_FLAGS = new Set(['-c', '--continue', '-r', '--resume', '--conversation']);

/** tmux がセッション名に許さない文字。ウィンドウとペインの区切りに使われている。 */
const TMUX_UNSAFE = /[.:]/g;

export class ConfigError extends Error {}

/**
 * 設定ファイルを探す。優先順は --config、$BOOTH_CONFIG、カレントから上に辿った
 * booth.toml、最後に ~/.config/booth/booth.toml。
 */
export function findConfigPath(explicit?: string): string {
  if (explicit) {
    if (!fs.existsSync(explicit)) {
      throw new ConfigError(`Config file not found: ${explicit}`);
    }
    return path.resolve(explicit);
  }

  const fromEnv = process.env.BOOTH_CONFIG;
  if (fromEnv) {
    if (!fs.existsSync(fromEnv)) {
      throw new ConfigError(`Config file not found (BOOTH_CONFIG): ${fromEnv}`);
    }
    return path.resolve(fromEnv);
  }

  let dir = process.cwd();
  for (;;) {
    const candidate = path.join(dir, 'booth.toml');
    if (fs.existsSync(candidate)) return candidate;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }

  const userConfig = path.join(os.homedir(), '.config', 'booth', 'booth.toml');
  if (fs.existsSync(userConfig)) return userConfig;

  throw new ConfigError(
    'No booth.toml found. Run `booth init` to create one, or pass --config <path>.'
  );
}

export function loadConfig(explicit?: string): Config {
  const configPath = findConfigPath(explicit);

  let raw: unknown;
  try {
    raw = parseToml(fs.readFileSync(configPath, 'utf8'));
  } catch (error) {
    throw new ConfigError(
      `Failed to parse ${configPath}: ${error instanceof Error ? error.message : String(error)}`
    );
  }

  const root = asTable(raw, 'config root');
  const defaults = root.defaults ? asTable(root.defaults, '[defaults]') : {};

  const targets = new Map<string, Target>();
  const targetTable = root.targets ? asTable(root.targets, '[targets]') : {};
  for (const [name, value] of Object.entries(targetTable)) {
    const t = asTable(value, `[targets.${name}]`);
    const composeFile = requireString(t.compose_file, `[targets.${name}].compose_file`);
    const service = requireString(t.service, `[targets.${name}].service`);
    const composePath = path.resolve(path.dirname(configPath), composeFile);
    targets.set(name, {
      name,
      composeFile: composePath,
      composeIsDir: isDirectory(composePath),
      service,
      serviceTemplate: service,
      project: optionalString(t.project, `[targets.${name}].project`),
      command: optionalCommand(t.command, `[targets.${name}].command`),
      continue: optionalBoolean(t.continue, `[targets.${name}].continue`),
    });
  }

  if (targets.size === 0) {
    throw new ConfigError(`${configPath} defines no [targets.*] entries.`);
  }

  const booths = new Map<string, BoothSpec>();
  const boothTable = root.booths ? asTable(root.booths, '[booths]') : {};
  for (const [name, value] of Object.entries(boothTable)) {
    const b = asTable(value, `[booths.${name}]`);
    booths.set(name, {
      target: optionalString(b.target, `[booths.${name}].target`),
      command: optionalCommand(b.command, `[booths.${name}].command`),
      workdir: optionalString(b.workdir, `[booths.${name}].workdir`),
      continue: optionalBoolean(b.continue, `[booths.${name}].continue`),
    });
  }

  const defaultTarget = optionalString(defaults.target, '[defaults].target');
  if (defaultTarget && !targets.has(defaultTarget)) {
    throw new ConfigError(`[defaults].target refers to unknown target '${defaultTarget}'.`);
  }

  return {
    path: configPath,
    workspacesRoot:
      optionalString(defaults.workspaces_root, '[defaults].workspaces_root') ??
      DEFAULT_WORKSPACES_ROOT,
    defaultTarget: defaultTarget ?? (targets.size === 1 ? [...targets.keys()][0] : undefined),
    defaultCommand: optionalCommand(defaults.command, '[defaults].command') ?? DEFAULT_COMMAND,
    defaultContinue: optionalBoolean(defaults.continue, '[defaults].continue') ?? DEFAULT_CONTINUE,
    targets,
    booths,
  };
}

/** --target を付けなかったときに booth が載るターゲットの名前。 */
export function homeTargetName(config: Config, name: string): string | undefined {
  return config.booths.get(name)?.target ?? config.defaultTarget;
}

/** booth 名（= フォルダ名）を解決する。tmux 側の名前は session に入る。 */
export function resolveBooth(
  config: Config,
  name: string,
  targetOverride?: string,
  continueOverride?: boolean
): Booth {
  validateName(name);

  const spec = config.booths.get(name) ?? {};
  const homeTarget = homeTargetName(config, name);
  const targetName = targetOverride ?? homeTarget;
  if (!targetName) {
    throw new ConfigError(
      `No target for booth '${name}'. Set [booths.${name}].target, [defaults].target, or pass --target.`
    );
  }

  const target = config.targets.get(targetName);
  if (!target) {
    throw new ConfigError(`Unknown target '${targetName}'. Known: ${[...config.targets.keys()].join(', ')}`);
  }

  const workdir = spec.workdir ?? path.posix.join(config.workspacesRoot, name);
  // [booths.*].command は本来のターゲットに向けて書かれている。--target で別の
  // ターゲットへ載せたときは、そのターゲット自身の command を優先する。
  // そうしないと、claude の無いコンテナで claude を起こそうとしてしまう。
  const baseCommand =
    (targetName === homeTarget ? spec.command ?? target.command : target.command ?? spec.command) ??
    config.defaultCommand;
  const command = baseCommand.map((arg) =>
    arg.replaceAll('{name}', name).replaceAll('{workdir}', workdir)
  );

  const continueSession = continueOverride ?? spec.continue ?? target.continue ?? config.defaultContinue;

  return {
    name,
    session: sessionName(config, name, target),
    target: withService(target, name),
    command,
    workdir,
    continueSession,
  };
}

/**
 * booth 名を tmux のセッション名に直す。
 *
 * tmux はセッション名の `.` と `:` を黙って `_` に置き換えて作る。さらに `-t` の
 * 対象指定では `.` をペイン、`:` をウィンドウの区切りとして読むため、booth 名を
 * そのまま渡すと「セッションは出来ているのに has-session が can't find pane で
 * 落ちる」という形で食い違う。git worktree を repo.branch で切ると必ず踏む。
 *
 * 同じコンテナを複数のターゲットが指していると (claude と agy の同居など)、
 * 同じフォルダのセッションがぶつかる。2つ目以降のターゲットには `@ターゲット名` を
 * 付けて分ける。`@` は booth 名に使えないので、フォルダ名とは衝突しない。
 */
export function sessionName(config: Config, name: string, target: Target): string {
  const base = tmuxSafe(name);
  return primaryTarget(config, target).name === target.name ? base : `${base}@${tmuxSafe(target.name)}`;
}

/** tmux のセッション名から、持ち主のターゲット名と接尾辞を除いた名前を引く。 */
export function sessionOwner(
  config: Config,
  session: string,
  target: Target
): { target: string; base: string } {
  const primary = primaryTarget(config, target).name;
  const at = session.lastIndexOf('@');
  if (at > 0) {
    const suffix = session.slice(at + 1);
    const owner = cohabitants(config, target).find(
      (t) => t.name !== primary && tmuxSafe(t.name) === suffix
    );
    if (owner) return { target: owner.name, base: session.slice(0, at) };
  }
  // 手で作られたセッションなど、心当たりの無い名前もここに来る。
  return { target: primary, base: session };
}

export function tmuxSafe(name: string): string {
  return name.replace(TMUX_UNSAFE, '_');
}

/** 同じコンテナを指すターゲット。自分自身を含み、設定に書かれた順に並ぶ。 */
function cohabitants(config: Config, target: Target): Target[] {
  const key = containerKey(target);
  return [...config.targets.values()].filter((t) => containerKey(t) === key);
}

/** 同居するターゲットのうち、接尾辞の付かない名前を使うもの。既定のターゲットを優先する。 */
function primaryTarget(config: Config, target: Target): Target {
  const group = cohabitants(config, target);
  return group.find((t) => t.name === config.defaultTarget) ?? group[0] ?? target;
}

/**
 * どのコンテナを指しているかの鍵。project を省略すると compose はフォルダ名を
 * 使うので、フォルダで書いてもその中のファイルで書いても同じ鍵になるようにする。
 */
function containerKey(target: Target): string {
  const dir = target.composeIsDir ? target.composeFile : path.dirname(target.composeFile);
  return JSON.stringify([target.project ?? null, target.project ? null : dir, target.serviceTemplate]);
}

/**
 * tmux に渡す argv を組み立てる。
 * --continue はプログラム名の直後に入れる。末尾に足すと、コマンドが最後に
 * プロンプトを取る書き方をしていたときにその引数として食われてしまう。
 */
export function launchCommand(booth: Booth): Launch {
  const [executable, ...rest] = booth.command;
  if (!booth.continueSession || executable === undefined) {
    return { command: booth.command, resuming: false };
  }
  if (booth.command.some((arg) => CONTINUE_FLAGS.has(arg))) {
    return { command: booth.command, resuming: false };
  }
  return { command: [executable, '--continue', ...rest], resuming: true };
}

/** service テンプレートを booth 名で埋めた実行先を返す。 */
export function withService(target: Target, name: string): Target {
  const service = target.serviceTemplate.replaceAll('{name}', name);
  return service === target.service ? target : { ...target, service };
}

/** サービス名を直接指定して実行先を作る。ls で compose に列挙させたときに使う。 */
export function withServiceName(target: Target, service: string): Target {
  return service === target.service ? target : { ...target, service };
}

/** service がテンプレートなら、対象サービスは compose 側に問い合わせないと分からない。 */
export function hasServiceTemplate(target: Target): boolean {
  return target.serviceTemplate.includes('{name}');
}

/** フォルダ名として妥当な形だけ通す。tmux に渡す形は sessionName() が作る。 */
export function validateName(name: string): void {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name)) {
    throw new ConfigError(
      `Invalid booth name '${name}'. Use letters, digits, dot, underscore and hyphen only.`
    );
  }
}

function isDirectory(p: string): boolean {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    // 無ければファイル扱いにしておく。存在しないことは composeArgs() が実行時に報告する。
    return false;
  }
}

function asTable(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new ConfigError(`${label} must be a table.`);
  }
  return value as Record<string, unknown>;
}

function requireString(value: unknown, label: string): string {
  const s = optionalString(value, label);
  if (s === undefined) throw new ConfigError(`${label} is required.`);
  return s;
}

function optionalBoolean(value: unknown, label: string): boolean | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'boolean') throw new ConfigError(`${label} must be a boolean.`);
  return value;
}

function optionalString(value: unknown, label: string): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') throw new ConfigError(`${label} must be a string.`);
  return value;
}

/** command は文字列でも配列でも書ける。文字列は空白で分割する。 */
function optionalCommand(value: unknown, label: string): string[] | undefined {
  if (value === undefined) return undefined;
  if (typeof value === 'string') {
    const parts = value.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) throw new ConfigError(`${label} must not be empty.`);
    return parts;
  }
  if (Array.isArray(value) && value.every((v) => typeof v === 'string')) {
    if (value.length === 0) throw new ConfigError(`${label} must not be empty.`);
    return value as string[];
  }
  throw new ConfigError(`${label} must be a string or an array of strings.`);
}
