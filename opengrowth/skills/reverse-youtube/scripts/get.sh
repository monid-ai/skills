#!/usr/bin/env bash
# usage, from the project folder: get.sh <provider> <endpoint> '<json body>' <name>   -> opengrowth/raw/<name>.json
# For query-string endpoints, set Q=1. Retries once when the source is down.
export NO_COLOR=1
dir="$PWD/opengrowth/raw"; mkdir -p "$dir"; out="$dir/$4.json"; run="$dir/$4.run"
[ -s "$out" ] && { echo "cached $4"; exit 0; }
flag=-i; [ -n "$Q" ] && flag=--query
for try in 1 2; do
  : > "$run"; code=
  if monid run -p "$1" -e "$2" "$flag" "$3" -w 60 --save "$run" > "$dir/$4.log" 2>&1 \
     && jq -e '.providerResponse.data // .output // empty' "$run" > "$out.tmp"; then
    mv "$out.tmp" "$out"; echo "ok $4"; exit 0
  fi
  code="$(jq -r '.providerResponse.httpStatus // empty' "$run" 2>/dev/null)"
  case "$code" in 502|503) ;; *) break ;; esac
done
msg="$(jq -r '.providerResponse.error | (.error.message? // .message? // tostring)' "$run" 2>/dev/null)"
[ -n "$code" ] && echo "FAILED $4: $code $msg" || { echo "FAILED $4"; tail -n 12 "$dir/$4.log"; }
exit 1
