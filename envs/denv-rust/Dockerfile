# Rust 開発用の派生イメージ(サンプル)。
#
# ベースイメージには Rust を入れていない。使わない環境までイメージが
# 大きくなるのを避けるためで、必要な人だけがこの派生イメージを使う。
# レイヤーはベースと共有されるため、増えるのは Rust の分だけである。
#
# ベースイメージのバージョンは scripts/bump_envs.sh が他の envs と揃えて更新する。
FROM tamuto/devenviron:2026.12.3

# 配置は公式の rust イメージに合わせる。
# CARGO_HOME 配下の registry / git はキャッシュであり、devcontainer.json で
# ボリュームにしている。CARGO_HOME ごとボリュームにすると
# イメージに入れた cargo / rustc が隠れてしまうため、キャッシュだけを分けている。
ENV RUSTUP_HOME=/usr/local/rustup \
    CARGO_HOME=/usr/local/cargo \
    PATH="/usr/local/cargo/bin:${PATH}"

# rustup で、ビルド時点の最新の stable を導入する。
# profile は minimal とし、開発で常用する rustfmt / clippy / rust-src だけを足す。
# (default profile は rust-docs を含み、容量の割に使われないため)
# rust-src は rust-analyzer が標準ライブラリを解析するのに要る。
# rust-analyzer 本体は VSCode 拡張が自前で持つため入れない。
RUN curl --proto '=https' --tlsv1.2 -fsSL https://sh.rustup.rs \
    | sh -s -- -y --no-modify-path --profile minimal --default-toolchain stable \
        -c rustfmt -c clippy -c rust-src \
&&  rustc --version \
&&  cargo --version

WORKDIR /workspaces
