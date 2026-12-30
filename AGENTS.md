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
| `src/scenes/` `src/art/` | `npm run scene`（アプリと Blender は書き出し済みの `public/scenes/storybook/` を読む） |
| `src/samples/` | `npm run samples` |
| `src/view/` `blender/build.py` の光や紙 | `npm run compare -- castle` と `-- night` で両方の見た目を比べる |

書き出す前のコードをそのまま画面で見るには `http://localhost:5178/?source=code`。

## 座標と約束

- 長さは mm。x = 右、y = 背表紙に沿って奥、z = 上。three.js へは `(x, z, PH/2 − y) × 0.01`、Blender へは `÷ 1000`（m）
- 機構の入出力は谷折り `Fold {o, k, b, n, angle}` だけ。だから何段でも重ねられる
- カメラは `CameraPose {eye, target, lens, focus, fstop}`。Web と Blender で同じ数値を使う
- Blender の自動の構図は `blender/camera.py`。輪郭が余白込みで収まる距離を解いている。数値を手で足して合わせず、余白（`_margin`）か向き（`_angles`）を変える
- 光と姿勢は必ず `Viewport.pose()` を通す（豆電球の明るさは姿勢の計算より先に要る）
- 照明プリセットの向きと色は `src/view/stage.ts` と `blender/build.py` の `LIGHTS` でそろえる。強さは別々に調整してある
- 紙の厚みは、のど際で台紙を抜けて隣の見開きに顔を出す。`src/view/bookView.ts` は見開きごとの切り取り面で防いでいる。紙の材質を足したら `clippingPlanes` を渡す
- 閉じた見開きは描かない。ただし引き出したタブだけは本の外に残るので描き続ける
- 豆電球は、紙に触れる角度（`BULB_CLEAR`）まで倒れたら隠す。値は `src/core/solver.ts` と `blender/kinematics.py` でそろえる

## ツール

- `tools/*.mjs` はヘッドレス Chrome（GPU あり）で動く。開発サーバーが無ければ自分で立てる
- スクリーンショット: `node tools/shoot.mjs shots.json 出力フォルダ`。画素の下にあるパーツを調べる: `node tools/pick.mjs`
- 出力は `out/`（git には入れない）
