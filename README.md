# popup-book — 本物の折り紙機構で動く、3Dの飛び出す絵本

**[ブラウザで遊ぶ（Live Demo）](https://popup-book.uep1up.xyz)** — インストール不要で、3ページの飛び出す絵本と「写真からつくる」ジェネレーターをそのまま触れます。

紙を拡大縮小して「飛び出したように見せる」ごまかしは使っていません。どの紙も長さの変わらない剛体で、本の開き角とタブの引き具合だけから、すべての姿勢を数式で求めています。だから閉じれば本当に平らになります。

同じ `scene.json` を、ブラウザ（Three.js）と Blender（Cycles）の両方が読みます。

![左が Web、右が Blender。同じデータを同じカメラで撮ったもの](docs/images/castle_split.jpg)

## 動かす

```bash
npm install
npm run dev        # → http://localhost:5178
```

必要なもの: Node.js 22.12 以上、Chrome。Blender 版には Blender 5.2 と ffmpeg も使います。

## 絵本をさわる

| やりたいこと | 操作 |
|---|---|
| ひらく・めくる・閉じる | ページをつまんで左右へドラッグ、`←` `→`、`Space` |
| 見開き2のタブを引く | 本か下の帯の「引っぱる →」をドラッグ、`T` |
| 光を変える | 下の帯で丸をつける、`L`（おまかせ → 朝 → 夕 → 夜） |
| 回り込む・寄る | 机をドラッグ、ホイール（ダブルクリックで元に戻す） |
| しくみを見る | 「しくみ」、`K`（折り線・糊しろ・θ などを重ねて表示） |
| 撮影モード | `M`（24秒のつなぎ目なしループ。MP4 / WebM / 連番PNG で保存） |
| 下の帯を隠す | `H`（`Esc` で戻る） |

## 1枚の絵からつくる

「写真からつくる」で PNG / JPG を選ぶかドロップすると、奥行きで4〜5枚の紙に切り分け、白フチ・糊しろ・支えを付けて本にします。閉じたときのはみ出しと紙どうしの貫通は、組み立てるたびに60姿勢で検算し、合わなければ知らせます（結果は「しくみ」で見られます）。

![くじらのサンプル](docs/images/maker.jpg)

- 奥行きの推定（Depth Anything V2 Small）はブラウザの中で動きます。**写真はどこにも送りません**
- 「写真からつくる」を開くと、初回だけモデル約50MBを裏で huggingface.co から先読みします。取得できないときは、色と位置から奥行きを推定する方法に自動で切り替わります
- 背景が透明な PNG は、輪郭をそのまま使います

「Blender用に書き出す」で `scene.json` と絵が入った zip を保存します。画面を開かずに作ることもできます。

```bash
npm run book -- 写真.jpg --title "うみの ほん"     # → out/books/写真/scene.json
npm run book -- fox                               # 内蔵サンプル: sheep / fox / whale
```

## Blender で撮る

```bash
# macOS の例（Windows / Linux では PATH の通った blender をそのまま使えます）
BLENDER=/Applications/Blender.app/Contents/MacOS/Blender

# 静止画（θ = 5°, 65°, 175°）。まずこれで見た目を確かめる
$BLENDER -b --factory-startup -P blender/render.py -- --spread castle --angles 5,65,175

# シームレスループ（16秒・1080p・30fps）
$BLENDER -b --factory-startup -P blender/render.py -- --spread castle --loop

# 1枚の絵から作った本
$BLENDER -b --factory-startup -P blender/render.py -- --scene out/books/fox/scene.json --name fox --angles 5,65,175
```

| 引数 | 意味 |
|---|---|
| `--spread` | 見開き: `spring` / `street` / `castle` |
| `--pull 1` | タブを引いた状態（`street` の夜） |
| `--light` | `morning` / `sunset` / `night`。省略すると見開きごとの光 |
| `--fps 60` `--seconds 20` `--res 3840x2160` | ループの長さと解像度。縦長（`1080x1350` など）でも本が切れない構図になる |
| `--samples` | 省略すると自動（静止画160・夜512、ループ48・夜128） |
| `--camera '<JSON>'` | Web 版と同じ形式の構図 |
| `--save-blend x.blend` `--no-render` | 組み立てたシーンを保存する / 描かずに終わる |

城のループは M5 Max で1コマ約3.4秒、480コマで約27分でした。途中で止めても、同じ指定で実行し直せば続きから描きます。シーンや設定を変えたときは、古いコマを使い回さず最初から描きます。

## Web と Blender を見比べる

```bash
npm run compare -- castle                      # spring / street / night / castle
npm run compare -- out/books/fox/scene.json    # 1枚の絵から作った本
npm run compare -- castle --loop               # 動画で比べる（先に Blender のループを描いておく）
```

`out/compare/` に、1枚を左右で分けた `_split` と、上下に並べた `_stack` ができます。`--loop` では境目が左右に動く `_loop_wipe.mp4` になります。

![夜の商店街](docs/images/night_split.jpg)

## コマンド

| コマンド | 内容 |
|---|---|
| `npm test` | 運動学・切り抜き・自動生成・スキーマ・描画・構図の単体テスト（TypeScript と Python） |
| `npm run build` | `dist/` に静的サイトを作る |
| `npm run movie` | 撮影モードのループを `out/web/<本の名前>.mp4` に書き出す（`npm run movie -- 出力先 --fps 60 --size 1080x1350 --format webm` など） |
| `npm run scene` | コードで描いた本を `public/scenes/<本の名前>/` に書き出し直す |
| `npm run samples` | 内蔵サンプル3種を `public/samples/` に書き出し直す |
| `npm run font` | 画面の書体から使う字だけを抜き出し直す（文言に新しい漢字を足したとき） |

## 構成

```text
schema/popup-scene.schema.json   共通シーンの仕様（JSON Schema）
src/core/       折り紙運動学（平行折り・段・V折り・プルタブ・支え）と検算。DOM に依存しない
src/scenes/     絵本の見開き（spring / street / castle など）と表紙
src/maker/      1枚の絵 → 層 → 紙の寸法 → scene.json
src/view/       Three.js の描画（紙・透過光・影・被写界深度）
src/app/        画面と操作、撮影モード
blender/        kinematics.py（src/core と同じ計算）, camera.py（構図）, build.py（組み立て）, render.py（撮影）
tools/          書き出し・比較・スクリーンショット
docs/kinematics.md   数式と、それを確かめるテストの対応表
```

## 知っておくこと

- 絵本の全開は 174〜175° です。閉じた見開きにも紙の厚みがあり、180° まで開くと紙がページを突き抜けるためです。1枚の絵から作った本は 180° まで開きます
- Blender のループは「閉 → 開 → 閉」だけです。タブを引く動きと昼夜の切り替わりは Web 版の撮影モードで撮れます
- 動作を確かめたのは macOS の Chrome だけです

## 素材とライセンス

- コード・オリジナル作画（絵本とサンプルの絵）: [MIT License](LICENSE)
- 机の木目と部屋の環境光: [Poly Haven](https://polyhaven.com)（CC0）。作者は [CREDITS.md](public/assets/polyhaven/CREDITS.md)
- 画面の書体: [Zen Antique Soft](https://github.com/googlefonts/zen-antique)（[OFL 1.1](src/app/fonts/OFL.txt)）
- 奥行き推定: [Depth Anything V2 Small](https://huggingface.co/onnx-community/depth-anything-v2-small)（Apache-2.0）
