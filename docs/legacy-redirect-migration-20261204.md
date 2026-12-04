# 旧 GitHub Pages 転送専用化（段階移行）
2026-12-04 所有者承認。新サイトは Cloudflare、旧 URL は無期限維持。
この PR は独立した転送 artifact の生成だけ。main の通常 HTML、Cloudflare の生成元、既存巡回、Worker、note、公開設定は変更しない。

- 新サイト本番監査、W49 note 実投稿、新 Search Console URL-prefix の所有権・sitemap 登録を確認。
- 旧 URL の一覧と新 canonical を照合。トップ、商品差分、ガイド、地域別、運営・プライバシーに一対一で即時 meta refresh を用意。JS有効時は検索条件やフラグメントも維持。
- node scripts/build-legacy-redirects.cjs /tmp/gacha-legacy-output で独立生成。出力をソースにコピーしない。2つの公開 JSON、既存 Google 所有権ファイルを保持。旧データ依存の完全な棚卸しが済むまでデプロイしない。
- GitHub Pages の現行 source は別途確認し、Actions artifact 方式に切り替える（設定変更が必要な場合のみ所有者操作）。Cloudflare は main の通常ソースを読み続ける。旧 JSON の更新・外部利用を調べ、必要なら互換配信を継続。旧 sitemap の扱いは Search Console 移行を確認後に決定。
- 実際の旧 URL の転送、クエリ、各地域、データ互換を検証してから旧コンテンツ配信を終了。転送だけは無期限維持。既存 Pages 設定と直前デプロイを記録しロールバック可能にする。
