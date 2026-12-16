"""MedGemma 2 E4B behind an OpenAI-compatible API on Modal (E8-11, ADR-29, ADR-13).

One NVIDIA L4 (24 GB), shut down after 5 idle minutes, so it costs nothing when nobody
uses it (Modal's free monthly credits cover a demo). The first request after idle starts
a container: about 1 to 2 minutes. The app's "warm" call starts it when a clinician opens
the dictation screen.

Before the first deploy (once):
  1. Accept the Health AI Developer Foundations terms for google/medgemma-2-E4B-it on
     Hugging Face (the model is gated).
  2. pip install modal && modal token new
  3. modal secret create huggingface HF_TOKEN=<read token>
  4. modal secret create triagelens-medgemma MEDGEMMA_API_KEY=<long random string>
Deploy:
  modal deploy ml/serving/medgemma_modal.py
Then set the Supabase secrets MEDGEMMA_URL (the printed URL + /v1) and MEDGEMMA_API_KEY.

No patient data is stored here: requests are not logged by this script, and vLLM's
request logging is turned off.
"""

import subprocess

import modal

MODEL = "google/medgemma-2-E4B-it"
REVISION = "394ee9f08c07a240872abc64a7b63e0bb8cbc13b"  # pinned: a new upload is a new ADR
VLLM = "0.34.0"
PORT = 8000

image = (
    modal.Image.debian_slim(python_version="3.12")
    .uv_pip_install(f"vllm=={VLLM}", "hf_transfer==0.1.9")
    .env({"HF_HUB_ENABLE_HF_TRANSFER": "1", "VLLM_NO_USAGE_STATS": "1", "DO_NOT_TRACK": "1",
          # The flashinfer sampler compiles at start-up and fails against this image's CUDA headers.
          "VLLM_USE_FLASHINFER_SAMPLER": "0"})
)
hf_cache = modal.Volume.from_name("triagelens-hf-cache", create_if_missing=True)
vllm_cache = modal.Volume.from_name("triagelens-vllm-cache", create_if_missing=True)

app = modal.App("triagelens-medgemma")


@app.function(
    image=image,
    gpu="L4",
    scaledown_window=5 * 60,
    timeout=20 * 60,
    secrets=[modal.Secret.from_name("huggingface"), modal.Secret.from_name("triagelens-medgemma")],
    volumes={"/root/.cache/huggingface": hf_cache, "/root/.cache/vllm": vllm_cache},
)
@modal.concurrent(max_inputs=16)
@modal.web_server(port=PORT, startup_timeout=15 * 60)
def serve():
    cmd = [
        "vllm", "serve", MODEL,
        "--revision", REVISION,
        "--served-model-name", MODEL,
        "--host", "0.0.0.0", "--port", str(PORT),
        "--api-key", "$MEDGEMMA_API_KEY",
        "--max-model-len", "8192",
        "--gpu-memory-utilization", "0.95",
        "--enforce-eager",  # no CUDA graphs: slower, but they do not fit on 24 GB beside the model
        "--max-num-seqs", "16",  # as many as max_inputs; the default of 256 leaves no KV cache
        "--enable-prefix-caching",  # the five runs share the same prompt
        "--limit-mm-per-prompt", '{"image":0,"audio":0,"video":0}',  # text only: less memory
        # Never log request contents (consult text). vLLM 0.34 dropped --disable-log-requests and
        # logs nothing by default; the explicit switch keeps it off if that default ever changes.
        "--no-enable-log-requests",
        "--uvicorn-log-level", "warning",
    ]
    subprocess.Popen(" ".join(f"'{c}'" if c.startswith("{") else c for c in cmd), shell=True)
