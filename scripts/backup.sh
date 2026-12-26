#!/usr/bin/env bash
# Gardé pour les tâches cron déjà installées : appelle backup.sh.
exec "$(dirname "$0")/../backup.sh" "${1:-./backups}"
