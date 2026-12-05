# SceneTrace Image Atlas

An interactive exhibition of matched photographs and generated images for the DATA602 course project. Each scene pairs a RAISE camera photograph with nine Synthbuster interpretations of a shared description.

[Open the interactive atlas](https://yangjj007.github.io/scenetrace-atlas/) · [Open the Streamlit edition](https://yangjj007.github.io/scenetrace-atlas/streamlit/)

## Explore

Scroll past the introduction to enter the full-screen atlas. Move the pointer over the floating photographs to magnify a local group, then click or tap one to inspect its scene. Filter by source or generator. In the scene comparison, keep the original photograph in view while switching the generated counterpart. The displayed examples form a curated exhibition from the 859-scene primary cohort.

## Run with Streamlit

From the repository root, using Python 3.11 or 3.12:

```sh
python -m pip install -r requirements.txt
python -m streamlit run web/streamlit/app.py
```

The app needs no API key, model download or private dataset credentials. The Streamlit Python entry point checks the manifest and serves the interactive atlas as a custom component. GitHub Pages serves the standalone component at the primary URL. The adjacent Streamlit edition executes the same Python entry point with Stlite in the browser. For Streamlit Community Cloud, select the main branch and `web/streamlit/app.py` as the entry point.

## Data and verification

The exhibit contains 44 complete scenes and 440 resized WebP images. The full primary study covers 859 scenes and 8,590 images. An additional 80 FLUX pilot images and alternate camera renderings are outside the primary comparison. The public bundle includes display thumbnails, prompts and exhibit-level features. See [the verification log](VERIFICATION.md) for the sample screening and independent count checks.

RAISE photographs and resized derivatives are © 2014 MMLAB. See [the complete RAISE license](web/licenses/RAISE_License.pdf), [the original RAISE site](http://mmlab.science.unitn.it/RAISE/) and [Dang-Nguyen et al., MMSys 2015](https://doi.org/10.1145/2713168.2713194). The generated images are resized derivatives of Quentin Bammey's [Synthbuster collection](https://zenodo.org/records/10066460), distributed under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). This is a noncommercial teaching exhibition.
