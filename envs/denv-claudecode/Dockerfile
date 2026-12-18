# Claude Code を Remote Control 付きで動かすための派生イメージ。
#
# コンテナ自身は何もしない。セッションは booth が中の tmux に作る。
# (tools/booth を参照)
#
# ベースイメージのバージョンは envs/devcontainer/Dockerfile と一致させること。
# VSCode 側と同じ devenviron を土台にすることで、
# どちらから作業しても同じ環境になることを担保している。
FROM tamuto/devenviron:2026.12.4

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

# MCP サーバはイメージに同梱せず、登録もイメージ側では行わない。
# ユーザスコープの登録先は ~/.claude.json であり、
# このファイルは組織情報の永続化のためホスト側から bind mount している。
# イメージに焼いた登録は覆い隠されてしまううえ、
# 登録内容を利用者が自由に決められた方が都合がよい。
# 登録はログインと同じく初回のみの手作業とする(README.md を参照)。
#
# MCP のツールをコンテナ内で uv tool install や npm install -g で入れても
# /root/.local は永続化していないため、作り直すと消える点に注意。
# 常設したいものはこの Dockerfile に追加する。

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
