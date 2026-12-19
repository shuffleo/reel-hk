#!/usr/bin/env bash
set -eu
script_dir=$(cd "$(dirname "$0")" && pwd)
root=${REEL_MODELS:-"$script_dir/../.models"}
export PYTHONPATH="$root/recognize-anything-7cb804a8609e9f4b1a50b7f31436d2df40bb9481${PYTHONPATH:+:$PYTHONPATH}"
export HF_HUB_OFFLINE=1
python3 "$script_dir/machine_labels.py" --ram "$root/ram.pth" --bert "$root/bert" --dino "$root/dino" --places "$root/places.pth" --categories "$root/categories.txt" "$@"
