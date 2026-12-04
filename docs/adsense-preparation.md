# Cloudflare版の広告審査準備（2026-12-04 JST）
追加費用0円。旧GitHub Pages、Worker、15分巡回、商品履歴、noteは変更しない。
Cloudflareビルドのみで独自の3ガイドを生成し、トップ・使い方・サイトマップから到達可能にする。
広告掲載はまだ行わない。公開済みの台帳を根拠に、実訪問・在庫・駐車条件等を捏造しない。

## 所有者が行う操作
1. https://adsense.google.com/ に既存アカウントでログイン（重複アカウントを作らない）。
2. サイト追加で https://harima-gacha-navi.pages.dev/ を指定。受付可否を確認する。
3. メタタグまたはads.txtの確認方法を選ぶ。画面で提示された自分のpub-16桁のIDとads.txtの行を照合する。IDは公開識別子。ログイン情報や認証コードは共有しない。
4. ID確認後のレビュー済みPRで config/adsense.json の mode を verification、publisherId を実IDにする。Cloudflare出力のトップの所有権メタタグとルートads.txtを生成する。プレビュー・旧サイトには出力しない。公開GETで両方の一致を確認した後、所有者が確認と審査リクエストを実施する。
5. 準備完了・ads.txtの承認を確認した後にのみ、別PRで広告コードを導入する。verificationは広告配信モードではない。Googleのプライバシーとメッセージで必要な地域の認定CMPを設定し、広告カテゴリ・子ども向け扱い・個人情報取扱いを確認する。広告コード導入と同時にプライバシーポリシーを実態に合わせる。
6. 最初はトップ・十分な掲載内容のある地域ページ等、1ページ1枠を目安に、操作ボタンや公式リンクから離した静的枠とする。コンテンツが少ない新着0件・プライバシー・問い合わせ画面には広告を置かない。自動広告の全画面・追従・自動更新を避ける。広告の自己クリック・テストのためのクリックをしない。

## 無料解析
Cloudflare dashboard > Workers & Pages > harima-gacha-navi > Metrics > Web Analytics > Enable。ダッシュボードの手動操作が必要。既に有効なら重複設定しない。次回デプロイで計測スニペットが付く。Search ConsoleはURLプレフィックス https://harima-gacha-navi.pages.dev/ を所有権確認し、sitemap.xmlを送信する。計測実績未確認なので収益予測はしない。有料サービスは契約しない。

## 確認・切戻し
node --test scripts/cloudflare-parallel.test.cjs
node scripts/verify-cloudflare-live.cjs --production
現在のconfigはdisabled/null。広告スクリプトや架空のads.txtは生成しない。verification以外の広告配信モードは意図的に未実装。停止時は実IDを削除しdisabled/nullに戻して再デプロイ。

公式資料:
- https://support.google.com/adsense/answer/7584263?hl=ja
- https://support.google.com/adsense/answer/12171612?hl=ja
- https://support.google.com/adsense/answer/13554116
- https://developers.cloudflare.com/pages/how-to/web-analytics/
