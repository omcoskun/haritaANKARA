#!/bin/sh
# Önizlemeleri hemen yenile (dal değişmediyse atlanır). Hepsini zorla: ./preview/refresh.sh --force
set -e
REPO=omcoskun/haritaANKARA
if [ "$1" = "--force" ]; then gh workflow run preview.yml -R $REPO -f force=true; else gh workflow run preview.yml -R $REPO; fi
sleep 5
gh run watch -R $REPO "$(gh run list -R $REPO -w preview.yml -L 1 --json databaseId -q '.[0].databaseId')" --exit-status
