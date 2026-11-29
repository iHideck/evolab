.PHONY: help
.DEFAULT_GOAL := help
help: # 使えるコマンドを表示する
	@grep -E '^[a-zA-Z_-]+:.*?# .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?# "}; {printf "\033[36m%-10s\033[0m %s\n", $$1, $$2}'

.PHONY: install
install: # 依存を入れる
	npm ci

.PHONY: serve
serve: # 手元でサイトを開く（http://localhost:3000/evolab/。止めるのは Ctrl+C）
	npm run dev

.PHONY: check
check: # lint・型・整形・単体テスト・静的書き出しのビルドを流す（CI と同じ）
	npm run check

.PHONY: format
format: # 書式を整える
	npm run format

.PHONY: build
build: # サイトを out/ に書き出す
	npm run build
