# 한양세무법인 서울지점 홈페이지

| 폴더 | 내용 |
|---|---|
| `site/` | 홈페이지 파일. 이 폴더의 내용이 홈페이지로 공개됩니다. |
| `scripts/` | 지원사업 공고 수집 프로그램 |
| `tests/` | 신고기한 계산과 공고 수집 시험. `npm test`로 실행합니다. |
| `.github/workflows/` | 공고 수집과 홈페이지 배포 설정 |

인증키는 파일에 적지 않고 저장소 설정의 Secrets에 `BIZINFO_API_KEY`, `DATA_GO_KR_API_KEY`로 등록합니다.
