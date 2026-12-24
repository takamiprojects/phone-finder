#!/usr/bin/env bash
# نسخة احتياطية يومية للقاعدة. شغّله من مجلد deploy، ويفضّل جدولته بـ cron:
#   0 3 * * * cd /path/to/phone-finder/deploy && ./backup.sh
set -euo pipefail
mkdir -p ../backups
docker compose exec -T mongo mongodump --db phone_finder --archive --gzip > "../backups/phone_finder-$(date +%F).archive.gz"
find ../backups -name 'phone_finder-*.archive.gz' -mtime +14 -delete   # نحتفظ بآخر 14 يوماً
echo "تمت النسخة الاحتياطية"
# الاستعادة:  docker compose exec -T mongo mongorestore --archive --gzip --drop < ../backups/phone_finder-YYYY-MM-DD.archive.gz
