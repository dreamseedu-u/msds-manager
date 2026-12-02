# INCERA MSDS 관리 프로그램 (웹)

브라우저에서 바로 여는 MSDS 관리대장 및 공단 CHEM-i 1장 출력 도구입니다.

- 주소: https://dreamseedu-u.github.io/msds-manager/
- 개발 원본: 비공개 저장소 `integrated-management-system`의 `feature/msds-manager` 브랜치

## 데이터 보안
- 이 저장소와 웹 주소는 **공개**입니다. 프로그램 코드와 가상·공개 샘플만 있습니다.
- 입력한 MSDS 데이터와 불러온 공단 PDF는 **사용자 PC의 브라우저에만 저장**되며 서버로 전송되지 않습니다.
- 다른 PC·다른 브라우저에서는 데이터가 보이지 않습니다. **[백업]**으로 JSON 파일을 받아 보관하세요.
- 업무 데이터, 백업 파일, 서버 주소·비밀번호, 인증키는 이 저장소에 올리지 마세요.

## 사용
1. 위 주소를 Chrome 또는 Edge로 엽니다.
2. 공단 화학물질정보 통합검색 → 유해/위험성정보의 [근로자]/[관리자] PDF를 받습니다.
3. **[공단 PDF 불러오기]** → 내용 확인 → 공단 자료 개정일 입력 → [저장] → A4 1장 출력 창.

자세한 기능은 개발 원본 저장소의 `msds_manager/README.md`를 참고하세요.

## 구성
`index.html` 화면 · `msds-core.js` 검색·기한 · `chemi-report.js` 1장 출력 · `chemi-pdf.js` 공단 PDF 읽기 · `lib/` pdf.js 3.11.174 (Mozilla, Apache 2.0) · `logo.png` INCERASOLUTION 로고
