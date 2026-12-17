# denv-go

devenviron を土台にした Go 開発用の devcontainer（サンプル）。

ベースイメージには Go を入れていない。使わない環境までイメージが大きくなるのを避けるためで、
必要なプロジェクトだけがこの派生イメージを使う。
レイヤーはベースイメージと共有されるため、増えるのは Go の分だけである。

## 導入されるもの

go.dev/dl の一覧から最新の stable を取得し、公開されている sha256 で照合して導入する。gopls / delve も最新版を入れる。
バージョンは固定しない。**イメージをビルドした時点の最新版**が入る。

## 使い方

`setup.sh` で `.devcontainer/denv/` を用意した後、この2ファイルを
ワークスペースの `.devcontainer/denv-go/` に置く。

```sh
mkdir -p .devcontainer/denv-go
wget -P .devcontainer/denv-go --header='Accept: application/vnd.github.raw' https://api.github.com/repos/tamuto/devenviron/contents/envs/denv-go/devcontainer.json
wget -P .devcontainer/denv-go --header='Accept: application/vnd.github.raw' https://api.github.com/repos/tamuto/devenviron/contents/envs/denv-go/Dockerfile
```

`.devcontainer/` 配下に設定が複数あると、VSCode の `Reopen in Container` で
どれを使うか選べる。認証情報などのマウントは `envs/devcontainer` と同じであり、
`.devcontainer/denv/` の実体を共有する。

## キャッシュ

依存の取得物はイメージに含めず、名前付きボリュームに置いている。
コンテナを作り直しても再取得にならない。

| ボリューム | マウント先 | 内容 |
| --- | --- | --- |
| `denv-go-modcache` | `/root/go/pkg/mod` | モジュールキャッシュ |
| `denv-go-buildcache` | `/root/.cache/go-build` | ビルドキャッシュ |

`go.mod` の `toolchain` 指定が導入済みのバージョンより新しい場合、Go は既定でそのツールチェーンを自動で取得する（`GOTOOLCHAIN=auto`）。取得先はモジュールキャッシュのボリュームになる。

## 更新

ツールチェーンを新しくするには、イメージを再ビルドする
（VSCode の `Rebuild Container`）。go.dev で新しい stable が出ていれば、それが入る。
