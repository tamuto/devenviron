# Codex CLI を動かすための派生イメージ。
#
# コンテナ自身は何もしない。Codex は docker compose exec で直接起動するか、
# booth で中の tmux に起こす(README.md を参照)。
#
# 以前は codex remote-control を常駐させていたが廃止した。
# experimental のうえ仕様の変更が続き(引数なしでデーモン化するようになった等)、
# 公式のペアリング手順もデスクトップアプリ前提で、コンテナでの運用が文書化されていないため。
#
# ベースイメージのバージョンは scripts/bump_envs.sh が他の envs と揃えて更新する。
FROM tamuto/devenviron:2026.12.3

# Codex は公式の standalone installer で導入する。常にビルド時点の最新版を導入する。
RUN curl -fsSL https://chatgpt.com/codex/install.sh | env CODEX_NON_INTERACTIVE=1 sh

ENV PATH="/root/.local/bin:${PATH}"

# Serena MCP。ツール本体と環境共通の登録をイメージへ含める。
# プロジェクト固有のMCPは各リポジトリの.codex/config.tomlで管理する。
#
# pythonは3.13を指定する。ベースイメージのpython(3.15)では、依存する
# tiktoken などにビルド済みのwheelが無く、ソースからのビルド(Rustが要る)で失敗するため。
# 指定したバージョンはuvが自前で取得するため、ベースイメージ側の構成には依存しない。
RUN uv tool install --python 3.13 serena-agent \
&&  serena init < /dev/null

COPY config.toml /etc/codex/config.toml

WORKDIR /workspaces

# コンテナは待機するだけ。Codex のセッションは利用者が exec で起こす。
CMD ["sleep", "infinity"]
