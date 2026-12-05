"""Serve the self-contained SceneTrace exhibition as a Streamlit component."""
import json
from pathlib import Path

import streamlit as st
import streamlit.components.v1 as components

WEB = Path(__file__).resolve().parents[1]
st.set_page_config(page_title="SceneTrace · Image Atlas", page_icon="◉", layout="wide")

@st.cache_data(show_spinner=False)
def load_exhibit():
    manifest = json.loads((WEB / "data" / "manifest.json").read_text(encoding="utf-8"))
    sources = {entry["id"] for entry in manifest["sources"]}
    scene_ids = {scene["id"] for scene in manifest["scenes"]}
    if len(scene_ids) != len(manifest["scenes"]):
        raise ValueError("Duplicate scene in the exhibit.")
    for scene in manifest["scenes"]:
        views = [image["source"] for image in scene["images"]]
        if len(views) != len(sources) or set(views) != sources:
            raise ValueError(f"Incomplete set of sources for {scene['id']}.")
    return manifest

st.markdown("""
<style>
[data-testid="stHeader"], [data-testid="stToolbar"], #MainMenu, footer { display: none; }
[data-testid="stAppViewContainer"], .stApp { background: #f7f7f3; }
main .block-container, [data-testid="stMainBlockContainer"] {
    padding: 0 !important; max-width: none !important;
}
iframe[title$="scenetrace_atlas"] {
    display: block;
    width: 100%;
    height: 100vh !important;
    height: 100dvh !important;
    border: 0;
}
[data-testid="stAppViewContainer"] [data-testid="stVerticalBlock"] { gap: 0; }
</style>
""", unsafe_allow_html=True)

atlas = components.declare_component("scenetrace_atlas", path=str(WEB))
atlas(manifest=load_exhibit(), key="scenetrace-exhibition")
