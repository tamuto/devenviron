# Antigravity CLI (agy) を動かすための派生イメージ。
#
# コンテナ自身は何もしない。セッションは booth が中の tmux に作る。
# (tools/booth を参照)
#
# ベースイメージのバージョンは envs/ 配下の他の環境と一致させること。
# scripts/bump_envs.sh がまとめて更新する。
FROM tamuto/devenviron:2026.12.6

# 公式のインストーラで導入する。/root/.local/bin/agy に単一バイナリが置かれる。
# バックグラウンドで自動更新されるため、バージョンは固定しない。
RUN curl -fsSL https://antigravity.google/cli/install.sh | bash

# 非対話実行でも agy を解決できるようPATHを通す。
ENV PATH="/root/.local/bin:${PATH}"

# MCP サーバなどの設定はイメージに焼かない。
# 登録先の ~/.gemini はホスト側から bind mount するため、焼いても隠れてしまう。

WORKDIR /workspaces

# コンテナは待機するだけ。セッションは booth が
# docker compose exec 経由で中の tmux に作る。
CMD ["sleep", "infinity"]
