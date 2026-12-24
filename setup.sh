#!/bin/bash
set -eu

mkdir -p .devcontainer/denv
mkdir -p .devcontainer/denv/.ssh
mkdir -p .devcontainer/denv/.aws
# AIエージェント(denv-claudecode / denv-antigravity)用のAWS認証情報。人用の .aws とは分けて管理する。
mkdir -p .devcontainer/denv/.aws-agent
mkdir -p .devcontainer/denv/.config/git
mkdir -p .devcontainer/denv/.claude
# Antigravity CLI(denv-antigravity)の認証情報・設定・会話履歴
mkdir -p .devcontainer/denv/.gemini

touch .devcontainer/denv/.aws/config
touch .devcontainer/denv/.aws/credentials
touch .devcontainer/denv/.aws-agent/config
touch .devcontainer/denv/.aws-agent/credentials
# gitの設定と認証情報は ~/.gitconfig / ~/.git-credentials ではなく
# ~/.config/git/ 配下(XDG)に置く。ファイル単位でbind mountすると、
# git の書き換え(lockファイルからのrename)が EBUSY で失敗するため。
# 書き込み先として選ばれるよう、空でも実体を作っておく必要がある。
touch .devcontainer/denv/.config/git/config
touch .devcontainer/denv/.config/git/credentials
touch .devcontainer/denv/.npmrc
# 空ファイルはJSONとして不正なため、中身のない場合のみ {} で初期化する
[ -s .devcontainer/denv/.claude.json ] || echo '{}' > .devcontainer/denv/.claude.json

wget -P .devcontainer --header='Accept: application/vnd.github.raw' https://api.github.com/repos/tamuto/devenviron/contents/envs/devcontainer/devcontainer.json
wget -P .devcontainer --header='Accept: application/vnd.github.raw' https://api.github.com/repos/tamuto/devenviron/contents/envs/devcontainer/Dockerfile

wget -P /usr/local/bin --header='Accept: application/vnd.github.raw' https://api.github.com/repos/tamuto/devenviron/contents/template/shell/denvdb8
wget -P /usr/local/bin --header='Accept: application/vnd.github.raw' https://api.github.com/repos/tamuto/devenviron/contents/template/shell/denvtime
ln -sf /usr/local/bin/denvdb8 /usr/local/bin/denvdb
chmod +x /usr/local/bin/denv*
