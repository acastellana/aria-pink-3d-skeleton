# Third-Party Licenses & Attribution

All application source code in this repository is licensed under the **MIT License** (see [LICENSE](LICENSE)). The bundled third-party 3D anatomical models, libraries, and fonts retain their own licenses listed below.

## 3D Anatomical Models (`*.glb`)

The 7 anatomical `.glb` files (`skeletal.glb`, `joints.glb`, `muscular.glb`, `visceral.glb`, `cardiovascular.glb`, `nervous.glb`, and `lymphatic.glb`) are derived from **BodyParts3D** via **Z-Anatomy** (and packaged via [nqwrc/3d-anatomy](https://github.com/nqwrc/3d-anatomy)).

Per the upstream Z-Anatomy `License.txt`, please preserve the following attribution when redistributing or adapting these models:

- **BodyParts3D** — The Database Center for Life Science — **CC-BY-SA 2.1 Japan**
- **Z-Anatomy** — The open source atlas of anatomy — **CC-BY-SA 4.0**

Additional sub-models included and adapted in the Z-Anatomy atlas:

- **"Brainder" and "White matter"** — University of Washington
- **"Cranial Nerves and Foramina"** — University of Dundee, CAHID — **CC-BY 4.0**
- **"Anatomy of the Inner Ear"** — University of Dundee School of Medicine — **CC-BY-NC-SA 4.0**
- **"Kidney"** — lissiecowley — **CC-BY-NC 4.0**

Anatomical structure definitions originate primarily from Wikipedia (**CC-BY-SA 3.0** and **GFDL**).

## JavaScript Libraries & Decoders

- **Three.js** (`three`) — **MIT License** — [mrdoob/three.js](https://github.com/mrdoob/three.js)
- **Draco 3D Geometry Decoder** (bundled inside `three/examples/jsm/libs/draco/`) — **Apache License 2.0** — [google/draco](https://github.com/google/draco)

## Fonts

- **Fredoka** and **Nunito** (loaded from Google Fonts) — **SIL Open Font License 1.1**
