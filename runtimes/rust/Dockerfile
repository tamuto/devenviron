# Rust のランタイムイメージ。
#
# 用途は2つ。
#   - CI/CD で Rust をビルド・テストするランタイムとして使う
#   - 他の Dockerfile から COPY --from で Rust を取り込む元として使う
#       COPY --from=tamuto/rust:<tag> /usr/local/rustup /usr/local/rustup
#       COPY --from=tamuto/rust:<tag> /usr/local/cargo /usr/local/cargo
#     (取り込む側でも RUSTUP_HOME / CARGO_HOME / PATH を同じに設定すること。README.md を参照)
#
# 配置は公式の rust イメージに合わせ、ツールチェーンを2つのディレクトリに収めている。
# rustup の配布物は古い glibc に合わせてビルドされているため、
# 取り込む側が Debian / Ubuntu 系であればそのまま動く。
FROM debian:bookworm-slim

# gcc / libc6-dev はリンカとして要る(rustc は最終的なリンクを cc に任せる)。
# 取り込む側では、build-essential などで同等のものが入っている必要がある。
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates curl gcc libc6-dev \
&&  rm -rf /var/lib/apt/lists/*

ENV RUSTUP_HOME=/usr/local/rustup \
    CARGO_HOME=/usr/local/cargo \
    PATH="/usr/local/cargo/bin:${PATH}"

# rustup で、ビルド時点の最新の stable を導入する。
# profile は minimal とし、開発で常用する rustfmt / clippy / rust-src だけを足す。
# (default profile は rust-docs を含み、容量の割に使われないため)
# rust-src は rust-analyzer が標準ライブラリを解析するのに要る。
RUN curl --proto '=https' --tlsv1.2 -fsSL https://sh.rustup.rs \
    | sh -s -- -y --no-modify-path --profile minimal --default-toolchain stable \
        -c rustfmt -c clippy -c rust-src \
&&  rustc --version \
&&  cargo --version

WORKDIR /workspaces
CMD ["/bin/bash"]
