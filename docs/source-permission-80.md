# 商品情報の回答を受け取ったときの手順（#80）

現在の台帳と別の、非公開の入力を使った事前検査です。この検査で実サイトの巡回先は増減しません。外部への送信・投稿・取得・有効化・原本への書き込みはありません。

## 回答の扱い

店舗別またはチェーン共通の単位で対象ページと回答者の権限を確認し、手元の非公開台帳に許容された操作、条件、対象日、再確認期限、取消先を記録します。メール本文、宛先、氏名、認証情報をGitHubに入れないでください。返信がない、担当を案内された、通常リンクだけ許可された場合に商品取得を開始することはできません。

- [バンダイナムコのサイトポリシー](https://bandainamco-am.co.jp/attention/)では通常リンクと掲載物の使用条件が異なります。サイトの管理主体はバンダイナムコエクスペリエンス。[施設FAQ](https://bnam-customer.my.site.com/AmusementSpot/s/)のフォームは営利目的の準備も禁止、[報道窓口](https://bandainamco-am.co.jp/inquiry_press/)は取材・撮影用です。8店の広告併設、繰り返し確認、名称とURLの保持、再表示について、用途に合う権利窓口の確認が必要です。既存の運営者設定は先方からの許可を表しません。ほか12店には拡大しません。
- [イオンファンタジーの条件](https://www.fantasy.co.jp/company/sitepolicy/)は営利目的等のリンクや利用を制限。現行の[会社問い合わせ](https://www.fantasy.co.jp/company/contact/)で許容範囲を個別確認します。5店は直接リンク、巡回、商品の掲載を保留。許諾が揃っても現行の停止設定を手入力だけで解除できません。店舗と商品の対応、区画・閉店、掲載対象がカプセルトイであること、運営者確認と別PRが必要です。

## オフラインでの入力検査

```text
node scripts/source-licenses.cjs --review <手元の条件ファイル.json>
node scripts/source-licenses.cjs
node --test scripts/source-safety.test.cjs
```

1番目は次の未承認例をリポジトリの外に保存して使用します。新しい提供元は sources に別行で登録し、batches 内は同じ id をキーに、確認対象の全改訂を配列で指定します。原文、画像、価格、在庫は不可です。契約条件と出所を別途人が確認し、確認番号だけを evidence に指定します。

```json
{
  "sources": [
    {
      "id": "review-pending",
      "state": "pending",
      "anchor": "hg-0031",
      "storeId": "hg-0031",
      "chain": "gashacoco",
      "scope": "store",
      "method": null,
      "url": null,
      "origin": null,
      "productBase": null,
      "kinds": [
        "listing"
      ],
      "evidence": null,
      "reviewedAt": null,
      "reviewBy": null,
      "keepHours": null,
      "interval": null,
      "gap": null,
      "allowNames": false,
      "allowLinks": false,
      "free": false,
      "ownerReviewed": false,
      "allowFetch": false,
      "allowPublish": false,
      "commercial": false,
      "storage": false,
      "robotsChecked": false,
      "enabled": false
    }
  ],
  "batches": {}
}
```

- 先方の明示的な回答と運営者の審査の両方があり、想定する取得から表示までの全条件が揃った場合のみ confirmed とします。取消は revoked、未確認は pending。真偽値はすべて独立して審査します。日時はタイムゾーン付きのISO形式で、期間外・失効間際は停止します。
- anchor は照合用の店舗IDです。store は同じ店の storeId、chain は storeId を null にします。共通情報を特定店舗への入荷に変換しません。対象は公式配信 official-feed、公式API official-api、提供されたファイル provided-file で、最後の方式は外部要求の候補も作りません。実行頻度は interval が分単位で60以上、同一配信元の間隔 gap はミリ秒単位で1000以上。指定条件がより長ければそちらを優先します。実際の取得機能はありません。
- 公式の固定ホストと一致するHTTPSだけを検査。別配信ドメイン、広告用パラメータ、認証を含むURL、特殊な形式には別審査が必要です。productBase は末尾スラッシュを含む商品URLの固定部分。商品URLはこれに productId を加えた形です。
- 商品は category が capsule、kind は店舗の listing・arrival・restock またはチェーンの product。ほかに chain、storeId、product、productId、url、publishedAt、detectedAt、1から連番の revision を指定します。訂正は検出時刻を延長せず、削除は deleted を true にした次の版で渡します。keepHours は1〜720時間、表示は初回検出から8時間未満かそれより短い保持期限内。失効・取消時は既存分も表示と保持の対象から外します。
- 終了2は保留・拒否。テストの結果も含め、終了0だけで実取得や許諾の成立は示しません。本番には期限到達時の停止、配信キャッシュ、付記、保存先、費用、ログやGitの過去版を含む保持条件を照合し、別の承認と検証が必要です。

## 既存8店舗を通常案内に縮小する場合

2番目のコマンドでは現在の店舗表から商品対象だけを除いた件数を求め、元の取得結果と台帳を変えずに履歴から非表示になる件数を表示します。3番目で1店の取消と、8店全体を案内だけにした一時ビルドを確認します。実際の反映手順は以下のとおりです。

1. 先方が許すリンク範囲と、対象の店舗ID・配信元を特定します。店舗リンクも不可ならこの案内版を使わずリンク保留とします。
2. 商品巡回と手動取得の両方から対象を除外し、店舗案内の区分へ変更します。既知データの識別子を再利用した再検出を防ぎます。
3. 配信中の product-links-history.json はGitHub公開履歴への302です。対象を含む転送を外して審査済みの履歴だけを返し、対象0件時には新着確認の休止を案内します。商品カード、地域、検索、件数、商品一覧、アーカイブ、キャッシュへの影響も検査します。
4. 従来の公開リポジトリ、配信済み素材、バックアップまではサイトの非表示で消せません。必要な削除範囲は権利者・運営者と別に確認し、承認なく履歴を書き換えないでください。
5. 新しい情報源の取り込みは公式手順で別途PRと確認を行い、新規登録の初回を新着扱いしません。判定が不明な間は保留を継続します。
