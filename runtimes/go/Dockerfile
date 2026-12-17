# Go のランタイムイメージ。
#
# 用途は2つ。
#   - CI/CD で Go をビルド・テストするランタイムとして使う
#   - 他の Dockerfile から COPY --from で Go を取り込む元として使う
#       COPY --from=tamuto/go:<tag> /usr/local/go /usr/local/go
#     (取り込む側でも PATH に /usr/local/go/bin を通すこと。README.md を参照)
#
# Go は /usr/local/go だけで完結する(公式の配布物を展開しただけ)ため、
# ディレクトリ1つのコピーで取り込める。
FROM debian:bookworm-slim

# git は go のモジュール取得で使う。curl / jq は導入時の取得と最新版の判定に使う。
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates curl jq git \
&&  rm -rf /var/lib/apt/lists/*

# ビルド時点の最新の stable を導入する。
# go.dev/dl の JSON は新しい順に並んでおり、stable の先頭が最新版である。
# 同じ JSON に載っている sha256 で照合する。
# GOOS/GOARCH の名前は dpkg のアーキテクチャ名(amd64 / arm64)と一致する。
RUN set -e; \
    arch="$(dpkg --print-architecture)"; \
    case "$arch" in amd64|arm64) ;; \
        *) echo "unsupported architecture: $arch" >&2; exit 1 ;; \
    esac; \
    file="$(curl -fsSL 'https://go.dev/dl/?mode=json' \
        | jq -er --arg arch "$arch" \
            'map(select(.stable)) | .[0].files[] | select(.os == "linux" and .arch == $arch and .kind == "archive") | "\(.filename) \(.sha256)"')"; \
    name="${file% *}"; sha="${file#* }"; \
    curl -fsSL "https://go.dev/dl/${name}" -o /tmp/go.tar.gz; \
    echo "${sha}  /tmp/go.tar.gz" | sha256sum -c -; \
    tar -C /usr/local -xzf /tmp/go.tar.gz; \
    rm /tmp/go.tar.gz; \
    /usr/local/go/bin/go version

ENV GOPATH=/root/go \
    PATH="/usr/local/go/bin:/root/go/bin:${PATH}"

WORKDIR /workspaces
CMD ["/bin/bash"]
