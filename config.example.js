/*
 * MSDS 프로그램 설정 견본
 *
 * 사용법
 *   1. 이 파일을 같은 폴더에 config.js 이름으로 복사합니다.
 *   2. config.js 안의 값만 직접 채웁니다.
 *   3. config.js 는 .gitignore 에 등록되어 GitHub에 올라가지 않습니다.
 *      (이 견본 파일 config.example.js 에는 실제 값을 넣지 마세요.)
 *
 * 서버 항목은 나중에 회사 서버와 연결할 때를 위한 자리입니다.
 * 현재 버전은 서버에 접속하지 않고, 이 PC의 브라우저에만 저장합니다.
 */
var MSDS_CONFIG = {
  // ---- 회사 서버 접속 정보 (직접 입력, 현재 버전에서는 사용하지 않음) ----
  serverUrl: '',      // 예: 'https://서버주소:포트'
  username: '',
  password: '',

  // ---- 업무 기준 ----
  reviewCycleDays: 365, // 최신본 확인 주기(일). 마지막 확인일 + 이 일수 = 다음 확인 기한
  warnDays: 30,         // 기한 며칠 전부터 '기한 임박'으로 표시할지

  // ---- CHEM-i 출력물 표기 ----
  logoFile: 'logo.png', // 이 폴더에 둔 INCERASOLUTION 공식 로고 파일명 (없으면 글자로 표시)
  teamName: '정보보안팀'
};
