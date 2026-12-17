# Go 開発用の派生イメージ(サンプル)。
#
# ベースイメージには Go を入れていない。使わない環境までイメージが
# 大きくなるのを避けるためで、必要な人だけがこの派生イメージを使う。
# レイヤーはベースと共有されるため、増えるのは Go の分だけである。
#
# ベースイメージのバージョンは scripts/bump_envs.sh が他の envs と揃えて更新する。
FROM tamuto/devenviron:2026.12.3

ENV GOPATH=/root/go \
    PATH="/usr/local/go/bin:/root/go/bin:${PATH}"

# ビルド時点の最新の stable を導入する。
# go.dev/dl の JSON は新しい順に並んでおり、stable の先頭が最新版である。
# 同じ JSON に載っている sha256 で照合する。
#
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
    go version

# エディタ連携に使う gopls と、デバッガの delve。
# VSCode の Go 拡張は無ければ自分で入れようとするが、
# イメージ側で持っておけば起動のたびに導入されることがない。
RUN go install golang.org/x/tools/gopls@latest \
&&  go install github.com/go-delve/delve/cmd/dlv@latest \
&&  go clean -cache -modcache

WORKDIR /workspaces
