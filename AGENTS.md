# AGENTS.md — popup-book

3Dの飛び出す絵本。使い方は [README.md](README.md)、数式は [docs/kinematics.md](docs/kinematics.md)。

## 絶対に守ること

1. **拡大縮小でごまかさない。** 紙パーツに `scale` を使わない。姿勢は開き角 θ とタブ変位 t だけから、`src/core/` の機構で求める
2. **機構を足す・直すときは3か所をそろえる。** `src/core/`（TypeScript）、`blender/kinematics.py`（Python）、`schema/popup-scene.schema.json`。同じ JSON を解いて一致することは `blender/test_kinematics.py` が確かめる
3. **閉じたときに平らで、はみ出さない。** 単段は `a + c ≤ pageWidth`、段は `d + h ≤ pageWidth`。新しい仕掛けは `tests/` に辺長保存・平坦・はみ出し・貫通のテストを足す
4. **描画の見た目は画像で確かめる。** Blender は θ = 5° / 65° / 175° を描き、貫通・宙浮き・剥離・白飛び・黒つぶれを自分の目で見てからループを描く

## 変更したあとにすること

| 変えた場所 | 実行すること |
|---|---|
| 何でも | `npm run typecheck` と `npm test` |
| `src/scenes/` `src/art/` | `npm run scene`（アプリと Blender は書き出し済みの `public/scenes/<本の名前>/` を読む） |
| `src/samples/` | `npm run samples` |
| `src/view/` `blender/build.py` の光や紙 | `npm run compare -- castle` と `-- night` で両方の見た目を比べる |

書き出す前のコードをそのまま画面で見るには `http://localhost:5178/?source=code`（ほかの本は `&book=名前` を足す）。

## 本を足すとき

※ 現在の公開版では、画面下の切替ボタン（「べつの本」）と `B` キーを隠して1冊目だけを見せています（2〜4冊目は `?book=grimoire` / `?book=awakened` / `?book=gacha` のURL直指定で開けます）。

1. `src/scenes/<名前>/` に表紙と見開きを描き、`src/scenes/index.ts` の `BOOKS` に登録する。タブを引くページは `src/scenes/flip.ts` を使う
2. `src/app/main.ts` の `SHELF` に名前を足し、`src/app/style.css` に `[data-book=名前]` の帯の色（昼と夜）を書く
3. `npm run scene` と `npm run font` のあと、`tests/scenes.test.ts` と `tests/view.test.ts` の一覧に加える
4. 撮影モードの台本は「3見開き・2つ目がタブのページ」が前提（演出つきの本は `movie/awakened.ts` と `movie/gacha.ts`）。光は本と見開きの `light` から決まる

段（`platform`）の後ろに立てる V折りは、閉じる途中で手前へ倒れて段にぶつかる。段の幅の内側には紙を置かず、左右別々の紙にして段の外側に立てる（例: `grimoire/dragon.ts` の翼）。

## 紙の差し替え（4冊目のガチャ）

引くたびに違う紙が立つ本は、紙を変形させず「どの紙を見せるか」だけを選ぶ。

- **人の差し替え**: 機構に `variant` を付ける。見開きの中で、選んだ `variant` の機構だけが表に出る。選ばれないものは描かず、検算にも入れない。検算とテストは `everyVariant()` で全員ぶん回す
- **札の差し替え**: 紙に `slot`（札の番号）を付け、見開きの `deck` に刷れる絵を並べる。替わるのは絵だけで、紙の形は同じ
- 何を見せるかは `ViewState.faces`。渡さなければ最初の1組が出る（Blender もこれと同じ）
- 人を足すとき: `gacha/roster.ts` に名簿、`gacha/units.ts` に絵を足し、`npm run scene -- gacha` と `npm run font`
- 抽選と記録は `src/app/wishes.ts`。**表示している割合（`RATES`）と天井（`PITY`）は、抽選と立て札が同じ値を読む。** 片方だけ書き換えない
- 既存のゲームや作品のキャラクター・紋章・固有名詞・画面デザインは使わない

## 座標と約束

- 長さは mm。x = 右、y = 背表紙に沿って奥、z = 上。three.js へは `(x, z, PH/2 − y) × 0.01`、Blender へは `÷ 1000`（m）
- 機構の入出力は谷折り `Fold {o, k, b, n, angle}` だけ。だから何段でも重ねられる
- カメラは `CameraPose {eye, target, lens, focus, fstop}`。Web と Blender で同じ数値を使う
- Blender の自動の構図は `blender/camera.py`。輪郭が余白込みで収まる距離を解いている。数値を手で足して合わせず、余白（`_margin`）か向き（`_angles`）を変える
- 光と姿勢は必ず `Viewport.pose()` を通す（豆電球の明るさは姿勢の計算より先に要る）
- 照明プリセットの向きと色は `src/view/stage.ts` と `blender/build.py` の `LIGHTS` でそろえる。強さは別々に調整してある
- 紙の厚みは、のど際で台紙を抜けて隣の見開きに顔を出す。`src/view/bookView.ts` は見開きごとの切り取り面で防いでいる。紙の材質を足したら `clippingPlanes` を渡す
- 絵の転送と初めての描画は、めくった瞬間にまとめて起こすと画面が止まる。`Viewport.later()` に積むと1コマ3msずつ片づき、見開きごとの初回の描画（`rehearse`）も紙が止まっている間に済む。見開きや材質を足しても、この列を通す
- 閉じた見開きは描かない。ただし引き出したタブだけは本の外に残るので描き続ける
- 豆電球は、紙に触れる角度（`BULB_CLEAR`）まで倒れたら隠す。値は `src/core/solver.ts` と `blender/kinematics.py` でそろえる

## 演出（`src/view/fx/`）

3冊目 `awakened` は `grimoire` の紙に `GrimoireFx`（`fx/grimoire.ts`）を、4冊目 `gacha` は `GachaFx`（`fx/gacha.ts`）を重ねたもの。共通の土台は `fx/fx.ts` の `Fx`、粒の動きは `fx/motions.ts`。演出のある本は `main.ts` の `LIVELY` に登録し、演出を使わない本では読み込まない（`main.ts` の `loadBook` で遅延読み込み）。

- **紙には触れない。** 姿勢も大きさも変えず、光と粒を足すだけ。画面の揺れはカメラ、部屋の暗さは照明で作る
- **状態を持たない。** 毎コマ「経過時間」と「いつ何が起きたか（`Cue`）」だけから全部を求める。画面の再生と動画の書き出しを同じ絵にするため。きっかけは、画面では `src/app/spells.ts`（4冊目は `wishes.ts`）、撮影では `src/app/movie/` の本ごとの台本が渡す。ガチャの時刻表は `fx/stars.ts` に1つだけ置き、演出・札のめくり・撮影がみな同じ表を読む
- 部品は 粒（`Particles`）・光の帯（`Ribbons`）・面（`Panel`）の3種類。使う数だけ `Pool` に用意し、足りなければ描かない。演出中に部品や光源を増やすと、シェーダーが作り直されて画面が止まる
- 光は `kit.ts` の `light()` を通す。ただ足すと、重なったところが白く飛んで紙の絵が消える
- 画面全体の閃光は1秒に3回まで。`gentle`（動きを減らす設定）では閃光・揺れ・ゆがみを弱める

## 画面の部品

- 部品は下の端の1本の帯（`.obi`）にすべて収める。絵本の上に浮くカードやパネルを足さない
- 赤（`--pen`）は「選んだ印の丸」と「手で動かすところ」だけに使う。箱のあるボタン（`.block`）は「写真をえらぶ」と「書き出す」だけ
- 夜の場面では `body.night` で帯の色が反転する。新しい部品の色は `--paper` `--ink` `--pen` から作る
- 文言に新しい字を足したら `npm run font`

## ツール

- `tools/*.mjs` はヘッドレス Chrome（GPU あり）で動く。開発サーバーが無ければ自分で立てる
- スクリーンショット: `node tools/shoot.mjs shots.json 出力フォルダ`。画素の下にあるパーツを調べる: `node tools/pick.mjs`
- 出力は `out/`（git には入れない）
