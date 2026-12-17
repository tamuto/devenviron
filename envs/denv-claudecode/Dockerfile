# Claude Code を Remote Control 付きで動かすための派生イメージ。
#
# コンテナ自身は何もしない。セッションは booth が中の tmux に作る。
# (tools/booth を参照)
#
# ベースイメージのバージョンは envs/devcontainer/Dockerfile と一致させること。
# VSCode 側と同じ devenviron を土台にすることで、
# どちらから作業しても同じ環境になることを担保している。
FROM tamuto/devenviron:2026.12.3

# Claude Code はネイティブインストーラで導入する。
# npm 版は 2026-01 (v2.1.15) に非推奨となっており、
# 結局同じネイティブバイナリを入れるだけのため利点がない。
#
# ネイティブ版はバックグラウンドで自動更新されるため、バージョンは固定しない。
# 「常に最新を導入する」という本プロジェクトの方針とも一致する。
# このため、このイメージにビルドマニフェストは用意しない。
# 記録が必要な構成はベースイメージ側の /etc/devenviron/manifest.txt が持つ。
RUN curl -fsSL https://claude.ai/install.sh | bash

# ネイティブインストーラは /root/.local/bin へ配置する。
# 非対話実行でも claude を解決できるようPATHを通す。
ENV PATH="/root/.local/bin:${PATH}"

# Serena MCP。セマンティックなコード検索・編集ツールを Claude Code へ提供する。
# uv はベースイメージに含まれているため追加導入は不要。
# uv tool install の実行ファイルは /root/.local/bin へ置かれるので、
# 上の PATH 設定でそのまま解決できる。
#
# serena init は設定の初期化。ビルド時に済ませておくことで、
# 実行時に初期化が走らないようにする。
# pythonは3.13を指定する。ベースイメージのpython(3.15)では、依存する
# tiktoken などにビルド済みのwheelが無く、ソースからのビルド(Rustが要る)で失敗するため。
# 指定したバージョンはuvが自前で取得するため、ベースイメージ側の構成には依存しない。
RUN uv tool install --python 3.13 serena-agent \
&&  serena init < /dev/null

# MCP サーバの登録はイメージ側では行わない。
# ユーザスコープの登録先は ~/.claude.json であり、
# このファイルは組織情報の永続化のためホスト側から bind mount している。
# イメージに焼いた登録は覆い隠されてしまううえ、
# 登録内容を利用者が自由に決められた方が都合がよい。
# 登録はログインと同じく初回のみの手作業とする(README.md を参照)。
#
# ここで導入するのはツール本体だけである。
# コンテナ内で uv tool install や npm install -g を実行しても
# /root/.local は永続化していないため、作り直すと消える点に注意。

# 初回利用時に対象言語の language server を取得するため、
# MCP の起動が既定のタイムアウトに収まらないことがある。
ENV MCP_TIMEOUT=60000

WORKDIR /workspaces

# コンテナは待機するだけ。Claude Code のセッションは booth が
# docker compose exec 経由で中の tmux に作る。
#
# ここでサーバモード (claude remote-control) を起動しないのは、
# それが「1 コンテナ = 1 プロジェクト = 1 セッション」に固定される形であり、
# プロジェクトを増やすたびに compose へサービスを足す必要があるためである。
# booth なら booth open <名前> だけで増やせ、セッション単位で落とせる。
#
# セッションを起こす前に、一度ログインとワークスペース信頼の承認が必要。
# README.md を参照。
CMD ["sleep", "infinity"]
