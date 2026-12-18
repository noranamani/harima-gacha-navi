# 情報源・権利の再点検（2026-12-18、#80）

[旧調査](SOURCE_AUDIT.md)の「バンダイはリンクのみ」は当初の記録。現状は #43、#45、#58、#76、#79 と `config/source-register.json` を参照。公式ページと各ホストの robots.txt を個別確認した。SNSへのログイン、投稿の取得、API契約、問い合わせ送信はしていない。新規の定期取得・商品転載の許可は今回確認できた範囲で0件。サイト側の運用承認と提供元の利用許諾は別に扱う。

## 既存の範囲

店舗IDで表す。公式案内と住所・Xの原本は stores.js。台帳の mode は従来の範囲を固定する。bandai は既存の8店、metadata は21件、link は3店で共通の森の一覧。収集先・店名の組を固定し、商品名を扱う時だけ既存の publicationApproved と店舗別許可を追加で確認。新設の地域ディレクトリはこの巡回台帳にも週次のリンク検査にも入れない。

- [バンダイナムコのサイトポリシー](https://bandainamco-am.co.jp/attention/) は通常のWebページへのリンクを許容。画像・PDF直リンク、誤認、掲載物の無許諾複製・送信等に制約。店番号 2,4,7,8,9,10,12,16 は1ページの事実名・個別リンクのみで同じ応答を使用。画像・在庫量・説明文・価格は保存しない。#45 で確認されたのは通常リンクの方針と運用上の承認。広告併設での反復取得、名称の保存・再表示を包括する提供元許諾は記録から確認できず。現行枠を拡大しない。手動 importer のみ実態に合わない非商用の名乗りがあり、運営サイトを示す記述に訂正。定期UAは元から別。UA修正を許諾根拠にしない。
- [イズミヤSC西神戸](https://bandainamco-am.co.jp/others/gashapon-bandai-officialshop/store/sc_nishikobe/item/)（29）は #58 で承認枠を維持するため未登録。同じ一覧形式で商品リンク候補あり。通常案内は可能。現行モードは店舗ページの変更確認のみ。9店目への自動拡大なし。別サイト [gashapon.jp](https://gashapon.jp/news/info_260603/) は事前許諾のない自動取得・使用を禁止。混用しない。
- [イオンファンタジーの条件](https://www.fantasy.co.jp/company/sitepolicy/) は営利・勧誘等を目的としたリンクに注意が必要。11,18,19,23,24 の従来案内は商品購入用リンクから切り離した案内。広告併設サイトでの解釈について照会推奨。掲載範囲は増やさない。11,19 はページ送りのある店舗ディレクトリのためページ変更を店の入荷と判断できない。18,24 は大津の別ID。23 は [明石3階](https://www.fantasy.co.jp/shoplist/shop-5991031/)。閉店した4階2号店は対象外。
- 掲載者から制限の申し出があったときは、該当ソースの収集と掲載を個別に保留し、許容された通常リンクのみに縮退。全商品収集の緊急停止は既存入力の publicationApproved を false にする審査済み変更。過去データやキャッシュは自動削除されないため、公開履歴・カード・地域ページ・配信先も別途確認する。停止フラグだけで既存表示まで消えるとは扱わない。

## 店舗・チェーンの照合

|店舗ID末尾|公式経路と判定|
|---|---|
|1,6,13,14,15|[#C-pla](https://toshin.jpn.com/cpla/)、[Cチャンネル](https://toshin.jpn.com/cchannel/) は店舗案内と特集。みゆき通り各店は別店舗。ピオレの既存プロフィールを維持。企業発信は各店の入荷を示さない。|
|3,5,32|[ガチャガチャの森・Pon!](https://www.gachagachanomori.com/shoplist/) の姫路、アスピア明石、神戸学園を確認。共通URLの変化を3店へ配布しない。|
|11,18,19,23,24|[PALO](https://www.fantasy.co.jp/brand/toysspotpalo/)・[景品とカプセルトイの混在一覧](https://www.fantasy.co.jp/prize/) に分類、名称、詳細、展開開始日。[詳細の例](https://www.fantasy.co.jp/prize/19638/) の取扱店舗ボタンは prize_id 付き一覧だが対象店舗との完全な対応を確認できず。関連プライズや展開日も店舗の入荷根拠に使わない。|
|31|[西神中央](https://gashacoco.jp/shop-list/3218)。[最新商品](https://gashacoco.jp/items/features)、[特集](https://gashacoco.jp/item-topics/)、[発売予定](https://gashacoco.jp/items/?ym=202612)、[詳細](https://gashacoco.jp/items/74002) はチェーン範囲。[アプリ案内](https://gashacoco.jp/app_help/) は一部対象外、在庫は原則毎時、全店展開の保証なし。この店舗の公開在庫対応は未確認。非公開経路は使わない。|
|30|[ドリームカプセル](https://www.dreamcapsule.co.jp/shop/) の [案内](https://dreamcapsule.shop/faq) は有人店の個別SNSを案内。[通販公式SNS](https://dreamcapsule.shop/about) のX、Instagram、Facebook、TikTok、YouTubeは店舗の在庫ではない。|
|17,20,21,22,25|[ガチャマンボウ](https://kakogawa.ario.jp/shop/3200000078/)、[CAPSULE POP](https://capil21.com/floorguide/2Ffloorguide/shop113-2)、[mini 1](https://www.himeji-festa.com/shop/detail/34)・[2](https://himeji-festa.com/shop/detail/29)、[ライズ](https://www.izumi.jp/tenpo/himeji/shop/life/nexus) は施設ガイド。施設のSNSと専門店の発信は別。|
|26,27,28|[OTAICHI](https://otaichi-pop-world.com/top/kakogawa_east/) は @otaichipopworld を掲載、支店専用と断定しない。[GiGO](https://www.gigo.co.jp/shops/a-himeji) の店舗SNS・景品と [土山](https://www.luluarq.co.jp/festaweb/land-tsuchiyama.html) のLINE・Instagram等の案内を確認。クレーン景品を含めず、店舗別カプセル商品と利用条件の両方を満たす公開配信は未確認。|

Bandaiの登録済みXは各店公式案内で照合。三木SA、イトーヨーカドー明石など表示のない店は別店のアカウントを補完しない。人物・同名アカウント・施設全体を店舗に紐付けない。外部サイトの対応変更があれば、公式店舗案内へ戻す。

## 県内の追加案内（12月18日）

- [追加11店と各照合先](../config/regional-links.json) の official は正式店舗、evidence は施設などの営業・所在地の照合先、unit は区画。公式が案内する「この店舗のアイテムを見る」から11店とも同じ店舗の通常HTMLを確認した。西神戸を含む12店は一覧へのリンクに限り、取得・転載・在庫推測をしない。既存の新着8店と合わせて20店の一覧を開ける。通常案内は上記のバンダイナムコのリンク条件による。各社の承認や提携を示すものではない。
- 店舗・施設の公式案内を出典に [既存店の補助リンク](../config/official-profiles.json) を追加。検索画面でXへの案内は26店・25アカウント。店舗別23、姫路のmini 2店共通1、OTAICHIのブランド1。共通・ブランドは手動の店別投稿審査にも渡さない。Instagramはみゆき通り2店、リバーシティー、加古川の計4店。外部SNSの画面、投稿内容や現在のアカウント利用可否は保証しない。配信先からリンクの根拠が消えた場合は当該案内を取り下げて再審査する。
- エキソアレの店舗ページに施設共通の [RSS案内](https://ekisoare.jp/shop/feed/) がある。個店の公式商品一覧との対応、配信内容と利用許諾を確認できないため取り込まない。その他のSNSも本文・画像の収集や埋込を行わず、本人確認済みの事実のみ審査候補にする。

## robots と配信経路

12月18日、robots.txt のみ各ホスト1回照合。bandainamco-am.co.jp、capil21.com、himeji-festa.com（www有無両方）は対象パス禁止を確認せず。fantasy、toshin、otaichi、ekisoare は管理用等の除外、gashacoco は管理用と /search、Ario はアプリ・サイネージ等、izumi は内部・検索等、GiGO は geohash 条件あり。www.gachagachanomori.com、www.dreamcapsule.co.jp、www.luluarq.co.jp は404。いずれも再利用許諾の証明にはしない。公式ページで店別の広告併用・保存条件まで明示したRSS/Atom/APIは特定できず。

- [Xの自動化](https://help.x.com/ja/rules-and-policies/x-automation) と [課金](https://docs.x.com/x-api/getting-started/pricing) を踏まえ、無人ブラウザ・画面認識・ミラー・有料読み取りは不採用。#23 の停止を維持。[埋込](https://help.x.com/ja/using-x/embed-x-feed) は表示と収集を分け、必要な同意と表示安定性の検証後。地域・ブランド別リンクで人が確認する。
- [Bluesky](https://docs.bsky.app/docs/api/app-bsky-feed-get-author-feed) は公開AppViewを利用できる場合も [制限](https://docs.bsky.app/docs/advanced-guides/rate-limits)・公式DID・再利用条件を先に確認。対象店舗公認のBluesky、Threadsは未確認。[Instagram](https://www.postman.com/meta/instagram/documentation/6yqw8pt/instagram-api)、[Threads](https://www.postman.com/meta/threads/documentation/dht3nzz/threads-api)、[Facebook](https://developers.facebook.com/docs/features-reference/page-public-content-access/) は対象アカウント、権限、上限、審査・保存条件未確定。公開表示だけで一括取得しない。
- [YouTubeのAtom通知](https://developers.google.com/youtube/v3/guides/push_notifications) はチャンネルと通知先の運用が必要。動画単位の更新で店別入荷を推測しない。[TikTok](https://developers.tiktok.com/docs/en/display-api-get-started/) は認可、[LINE](https://developers.line.biz/en/docs/messaging-api/receiving-messages/) は自分のチャネルへのイベント。いずれも他者の投稿を自由に定期保存する仕組みとして扱わない。対象店舗が許可したデータ提供を優先。

## 照会案（未送信）

> 播磨ガチャ入荷ナビでは店舗の公式案内を紹介し、別枠に楽天の広告を掲載しています。公式ページへの通常リンク、商品一覧の先頭ページを最大15分に一度読み取ること、商品名と公式URL・検出日時のみの紹介、公開履歴最大30日と再検出防止用の既知情報の保持はそれぞれ可能でしょうか。公開リポジトリの履歴に変更前の情報が残り得ます。画像、説明文、在庫数、価格は転載しません。ご指定の提供方法、取得間隔、表記、保存期間、訂正や削除の方法があればお教えください。

イオンファンタジーには広告併設時の店舗案内リンクの可否と、カプセルトイ限定の取扱店データ提供可否を分けて質問する。Xやその他SNSは公式提供者の許可条件も確認する。
