import type { MfdsEnvelope } from "./mfds";

// Captured verbatim from the public MFDS APIs on 2026-12-30 (PermissionInfo
// service version 08) with a valid service key. Bodies only (no key, no request
// URL). Korean text is asserted to round-trip intact by tests/api.test.ts; the
// detail item's NB_DOC_DATA (66 KB) is omitted for size —
// tests/markdowntestdata/a.xml covers the real NB document structure.

export const upstreamEasyDrugList: MfdsEnvelope = {
    header: {
        resultCode: "00",
        resultMsg: "NORMAL SERVICE.",
    },
    body: {
        pageNo: 1,
        totalCount: 0,
        numOfRows: 10,
    },
};

export const upstreamPermissionList: MfdsEnvelope = {
    header: {
        resultCode: "00",
        resultMsg: "NORMAL SERVICE.",
    },
    body: {
        pageNo: 1,
        totalCount: 4,
        numOfRows: 10,
        items: [
            {
                ITEM_SEQ: "201501271",
                ITEM_NAME: "콘서타OROS서방정36밀리그램(메틸페니데이트염산염)",
                ITEM_ENG_NAME: "CONCERTA OROS Tablet 36mg",
                ENTP_NAME: "(주)한국얀센",
                ENTP_ENG_NAME: "Janssen Korea Ltd.",
                ENTP_SEQ: "19940315",
                ENTP_NO: "24",
                ITEM_PERMIT_DATE: "20150311",
                INDUTY: "마약류수출입업자",
                PRDLST_STDR_CODE: "201501271",
                SPCLTY_PBLC: "전문의약품",
                PRDUCT_TYPE: "[01150]각성제,흥분제",
                PRDUCT_PRMISN_NO: "24",
                ITEM_INGR_NAME:
                    "Methylphenidate Hydrochloride/Methylphenidate Hydrochloride/Methylphenidate Hydrochloride",
                ITEM_INGR_CNT: "3",
                BIG_PRDT_IMG_URL:
                    "https://nedrug.mfds.go.kr/pbp/cmn/itemImageDownload/1Pm2hufPvQL",
                PERMIT_KIND_CODE: "허가",
                CANCEL_DATE: null,
                CANCEL_NAME: "정상",
                EDI_CODE: "646902060",
                BIZRNO: "1208111440",
            },
            {
                ITEM_SEQ: "201501273",
                ITEM_NAME: "콘서타OROS서방정54밀리그램(메틸페니데이트염산염)",
                ITEM_ENG_NAME: "CONCERTA OROS Tablet 54mg",
                ENTP_NAME: "(주)한국얀센",
                ENTP_ENG_NAME: "Janssen Korea Ltd.",
                ENTP_SEQ: "19940315",
                ENTP_NO: "24",
                ITEM_PERMIT_DATE: "20150311",
                INDUTY: "마약류수출입업자",
                PRDLST_STDR_CODE: "201501273",
                SPCLTY_PBLC: "전문의약품",
                PRDUCT_TYPE: "[01150]각성제,흥분제",
                PRDUCT_PRMISN_NO: "25",
                ITEM_INGR_NAME:
                    "Methylphenidate Hydrochloride/Methylphenidate Hydrochloride/Methylphenidate Hydrochloride",
                ITEM_INGR_CNT: "3",
                BIG_PRDT_IMG_URL:
                    "https://nedrug.mfds.go.kr/pbp/cmn/itemImageDownload/1Pm2KqaUvzy",
                PERMIT_KIND_CODE: "허가",
                CANCEL_DATE: null,
                CANCEL_NAME: "정상",
                EDI_CODE: "646902070",
                BIZRNO: "1208111440",
            },
            {
                ITEM_SEQ: "202005265",
                ITEM_NAME: "콘서타OROS서방정18밀리그램(메틸페니데이트염산염)",
                ITEM_ENG_NAME: "CONCERTA OROS Tablet 18mg",
                ENTP_NAME: "(주)한국얀센",
                ENTP_ENG_NAME: "Janssen Korea Ltd.",
                ENTP_SEQ: "19940315",
                ENTP_NO: "24",
                ITEM_PERMIT_DATE: "20200722",
                INDUTY: "마약류수출입업자",
                PRDLST_STDR_CODE: "202005265",
                SPCLTY_PBLC: "전문의약품",
                PRDUCT_TYPE: "[01150]각성제,흥분제",
                PRDUCT_PRMISN_NO: "33",
                ITEM_INGR_NAME:
                    "Methylphenidate Hydrochloride/Methylphenidate Hydrochloride/Methylphenidate Hydrochloride",
                ITEM_INGR_CNT: "3",
                BIG_PRDT_IMG_URL:
                    "https://nedrug.mfds.go.kr/pbp/cmn/itemImageDownload/1NOwp2F6Iqa",
                PERMIT_KIND_CODE: "허가",
                CANCEL_DATE: null,
                CANCEL_NAME: "정상",
                EDI_CODE: "646902360",
                BIZRNO: "1208111440",
            },
            {
                ITEM_SEQ: "202005266",
                ITEM_NAME: "콘서타OROS서방정27밀리그램(메틸페니데이트염산염)",
                ITEM_ENG_NAME: "CONCERTA OROS Tablet 27mg",
                ENTP_NAME: "(주)한국얀센",
                ENTP_ENG_NAME: "Janssen Korea Ltd.",
                ENTP_SEQ: "19940315",
                ENTP_NO: "24",
                ITEM_PERMIT_DATE: "20200722",
                INDUTY: "마약류수출입업자",
                PRDLST_STDR_CODE: "202005266",
                SPCLTY_PBLC: "전문의약품",
                PRDUCT_TYPE: "[01150]각성제,흥분제",
                PRDUCT_PRMISN_NO: "34",
                ITEM_INGR_NAME:
                    "Methylphenidate Hydrochloride/Methylphenidate Hydrochloride/Methylphenidate Hydrochloride",
                ITEM_INGR_CNT: "3",
                BIG_PRDT_IMG_URL:
                    "https://nedrug.mfds.go.kr/pbp/cmn/itemImageDownload/1Oikd3yeYfA",
                PERMIT_KIND_CODE: "허가",
                CANCEL_DATE: null,
                CANCEL_NAME: "정상",
                EDI_CODE: "646902370",
                BIZRNO: "1208111440",
            },
        ],
    },
};

export const upstreamPermissionDetailItem: Record<string, unknown> = {
    ITEM_SEQ: "201501271",
    ITEM_NAME: "콘서타OROS서방정36밀리그램(메틸페니데이트염산염)",
    ENTP_NAME: "(주)한국얀센",
    ITEM_PERMIT_DATE: "20150311",
    CNSGN_MANUF:
        "(원료칭량~투명코팅)Janssen-Cilag Manufacturing,L.L.C., (포장) Janssen Ortho, L.L.C",
    ETC_OTC_CODE: "전문의약품",
    CHART: "흰색의 장방형 필름코팅 정제",
    BAR_CODE: "8806469020601,8806469020618",
    MATERIAL_NAME:
        "총량 : 1정 (약 519mg 중)|성분명 : 메틸페니데이트염산염|분량 : 7.52|단위 : 밀리그램|규격 : 별규|성분정보 : ;총량 : 1정 (약 519mg 중)|성분명 : 메틸페니데이트염산염|분량 : 20.48|단위 : 밀리그램|규격 : 별규|성분정보 : ;총량 : 1정 (약 519mg 중)|성분명 : 메틸페니데이트염산염|분량 : 8.00|단위 : 밀리그램|규격 : 별규|성분정보 :",
    EE_DOC_ID: "HTTPS://NEDRUG.MFDS.GO.KR/PBP/CMN/PDFDOWNLOAD/201501271/EE",
    UD_DOC_ID: "HTTPS://NEDRUG.MFDS.GO.KR/PBP/CMN/PDFDOWNLOAD/201501271/UD",
    NB_DOC_ID: "HTTPS://NEDRUG.MFDS.GO.KR/PBP/CMN/PDFDOWNLOAD/201501271/NB",
    INSERT_FILE: "HTTPS://NEDRUG.MFDS.GO.KR/PBP/CMN/PDFDOWNLOAD/201501271/II",
    STORAGE_METHOD: "15-30°C, 밀폐용기, 습기를 피해 보관",
    VALID_TERM: "제조일로부터 24 개월",
    REEXAM_TARGET: null,
    REEXAM_DATE: null,
    PACK_UNIT: "30정/병",
    EDI_CODE: "646902060",
    PERMIT_KIND_NAME: "허가",
    ENTP_NO: "24",
    MAKE_MATERIAL_FLAG: "완제의약품",
    NEWDRUG_CLASS_NAME: "",
    INDUTY_TYPE: "마약류수출입업자",
    CANCEL_DATE: null,
    CANCEL_NAME: "정상",
    CHANGE_DATE: "20260806",
    NARCOTIC_KIND_CODE: "향정",
    GBN_NAME:
        "사용상의 주의사항, 2026-08-06/사용상의 주의사항, 2024-10-24/사용상의 주의사항, 2023-07-20/사용상의 주의사항, 2022-05-27/사용상주의사항변경(부작용포함), 2021-03-23/사용상주의사항변경(부작용포함), 2020-09-21/사용상주의사항변경(부작용포함), 2020-03-31/사용상주의사항변경(부작용포함), 2019-07-22/사용상주의사항변경(부작용포함), 2018-03-09/사용상주의사항변경(부작용포함), 2017-10-24/사용상주의사항변경(부작용포함), 2016-05-27",
    TOTAL_CONTENT:
        "1정 (약 519mg 중)-약물층1/1정 (약 519mg 중)-약물층2/1정 (약 519mg 중)-방출층/1정 (약 519mg 중)-멤브레인층/1정 (약 519mg 중)-약물코팅층/1정 (약 519mg 중)-색소코팅층/1정 (약 519mg 중)-투명코팅층",
    EE_DOC_DATA:
        '<DOC title="효능효과" type="EE">\r\n  <SECTION title="">\r\n    <ARTICLE title="주의력결핍과잉행동장애(ADHD:attention-deficit hyperactivity disorder)의 치료.">\r\n      <PARAGRAPH tagName="p" textIndent="" marginLeft=""><![CDATA[ADHD에 대한 이 약의 치료효과는 DSM-IV 기준에 부합하는 6세 이상 17세 이하의 소아 및 청소년과 18세 이상 65세 이하의 성인 ADHD환자를 대상으로 한 임상시험에서 입증되었다.]]></PARAGRAPH>\r\n      <PARAGRAPH tagName="p" textIndent="" marginLeft=""><![CDATA[진단은 DSM기준 또는 ICD 가이드라인에 따라 실시해야 한다.]]></PARAGRAPH>\r\n    </ARTICLE>\r\n    <ARTICLE title="진단시 특별히 고려할 점">\r\n      <PARAGRAPH tagName="p" textIndent="" marginLeft=""><![CDATA[이 증상의 특별한 병인은 알려져 있지 않으며 단독의 진단검사법도 없다. 적절한 진단을 위해서는 의학적이면서 특수한 심리적, 교육적, 사회적 자원이 필요하다. 학습장애는 있거나 없을 수도 있다. 환자의 모든 병력과 평가에 기초하여 진단해야 하며 DSM 기준에 있는 특징적인 증상 수의 존재 여부에만 의존하여 진단하여서는 안된다.]]></PARAGRAPH>\r\n    </ARTICLE>\r\n    <ARTICLE title="세심한 치료 프로그램의 필요성">\r\n      <PARAGRAPH tagName="p" textIndent="" marginLeft=""><![CDATA[이 약은 ADHD의 환자에 대한 다른 치료방법(심리적, 교육학적, 사회적)이 포함된 전체 치료프로그램 내 필수적인 부분으로 사용될 수 있다. 약물 치료는 이 증상을 가지고 있는 모든 환자에게 필요한 것은 아니다. 이 약은 환경적인 요인 및/또는 다른 일차성 정신과 장애(정신이상 포함)에 이차적으로 수반되어 ADHD 증상을 나타내는 환자에는 적합하지 않다. 적절한 교육을 통한 대체치료가 필수적이며 심리·사회학적 치료방법도 유익하다. 한가지의 치료방법으로 불충분한 경우에 이 약의 처방 여부를 결정하는 것은 환자 증상의 만성 정도와 중증도에 대한 의사의 평가에 따라 좌우될 수 있다.]]></PARAGRAPH>\r\n    </ARTICLE>\r\n  </SECTION>\r\n</DOC>',
    UD_DOC_DATA:
        '<DOC title="용법용량" type="UD">\r\n  <SECTION title="">\r\n    <ARTICLE title="">\r\n      <PARAGRAPH tagName="p" textIndent="" marginLeft=""><![CDATA[1일 1회 오전에 경구 투여한다.]]></PARAGRAPH>\r\n      <PARAGRAPH tagName="p" textIndent="" marginLeft=""><![CDATA[이 약은 물과 함께 정제 그대로 복용해야 한다. 정제를 씹거나 자르거나 분쇄해서는 안된다. 이 약은 음식과 함께 복용하여도 무관하다.]]></PARAGRAPH>\r\n    </ARTICLE>\r\n    <ARTICLE title="1) 메틸페니데이트를 처음 투여받는 환자">\r\n      <PARAGRAPH tagName="table" textIndent="" marginLeft=""><![CDATA[<tbody> \n <tr> \n  <td> <p>환자연령</p> </td> \n  <td> <p>권장초기용량</p> </td> \n </tr> \n <tr> \n  <td> <p>소아(6-12세)</p> </td> \n  <td> <p>18mg/day</p> </td> \n </tr> \n <tr> \n  <td> <p>청소년(13-17세)</p> </td> \n  <td> <p>18mg/day</p> </td> \n </tr> \n <tr> \n  <td> <p>성인(18-65세)</p> </td> \n  <td> <p>18mg 또는 36mg/day</p> </td> \n </tr> \n</tbody>]]></PARAGRAPH>\r\n    </ARTICLE>\r\n    <ARTICLE title="2) 최근 메틸페니데이트 투여받은 환자">\r\n      <PARAGRAPH tagName="p" textIndent="" marginLeft=""><![CDATA[메틸페니데이트 속방제제 1일 2회 또는 1일 3회 또는 메틸페니데이트 서방제제(8시간 지속형)를 10-60mg/일 투여받은 환자에서의 권장 용량은 아래의 표와 같다.]]></PARAGRAPH>\r\n      <PARAGRAPH tagName="table" textIndent="" marginLeft=""><![CDATA[<tbody> \n <tr> \n  <td> <p>기존메틸페니데이트</p> <p>1일용량</p> </td> \n  <td> <p>콘서타OROS서방정(12시간 지속형) 권장 초기용량</p> </td> \n </tr> \n <tr> \n  <td> <p>5mg 메틸페니데이트 1일 2회 또는 3회,</p> <p>20mg 메틸페니데이트 서방제제(8시간 지속형)</p> </td> \n  <td> <p>18mg 1일 1회</p> </td> \n </tr> \n <tr> \n  <td> <p>10mg 메틸페니데이트 1일 2회 또는 3회, 40mg 메틸페니데이트 서방제제(8시간 지속형)</p> </td> \n  <td> <p>36mg 1일 1회</p> </td> \n </tr> \n <tr> \n  <td> <p>15mg 메틸페니데이트 1일 2회 또는 3회,</p> <p>60mg 메틸페니데이트 서방제제(8시간 지속형)</p> </td> \n  <td> <p>54mg 1일 1회</p> </td> \n </tr> \n <tr> \n  <td> <p>20mg 메틸페니데이트 1일 2회 또는 3회</p> </td> \n  <td> <p>72mg 1일 1회</p> </td> \n </tr> \n</tbody>]]></PARAGRAPH>\r\n      <PARAGRAPH tagName="p" textIndent="" marginLeft=""><![CDATA[위의 용법, 용량 외에 다른 용법, 용량으로 메틸페니데이트를 투여받은 환자에 대해서는 임상적 판단에 따라 초기용량을 설정한다.]]></PARAGRAPH>\r\n    </ARTICLE>\r\n    <ARTICLE title="3) 용량 적정:">\r\n      <PARAGRAPH tagName="p" textIndent="" marginLeft=""><![CDATA[투여용량은 환자의 증상 및 약물 반응에 따라 환자별로 설정하도록 한다. 임상적 유익성 및 내약성 평가에 기초할 때 저용량에서 최적의 반응을 보이지 않은 환자는 1주 간격으로 18mg씩 용량을 증가시킬 수 있다.]]></PARAGRAPH>\r\n      <PARAGRAPH tagName="p" textIndent="" marginLeft=""><![CDATA[환자 연령에 따른 최대 투여 용량은 아래의 표와 같다.]]></PARAGRAPH>\r\n      <PARAGRAPH tagName="table" textIndent="" marginLeft=""><![CDATA[<tbody> \n <tr> \n  <td> <p>환자연령</p> </td> \n  <td> <p>최대투여용량</p> </td> \n </tr> \n <tr> \n  <td> <p>소아(6-12세)</p> </td> \n  <td> <p>54mg/day</p> </td> \n </tr> \n <tr> \n  <td> <p>청소년(13-17세)</p> </td> \n  <td> <p>72mg/day, 단, 2mg/kg/day를 초과하지 않는다.</p> </td> \n </tr> \n <tr> \n  <td> <p>성인(18-65세)</p> </td> \n  <td> <p>72mg/day</p> </td> \n </tr> \n</tbody>]]></PARAGRAPH>\r\n      <PARAGRAPH tagName="p" textIndent="" marginLeft=""><![CDATA[메틸페니데이트로써 18mg과 36mg 사이의 용량을 처방할 때 27mg을 사용할 수 있다.]]></PARAGRAPH>\r\n    </ARTICLE>\r\n    <ARTICLE title="4) 유지 및 장기간 치료">\r\n      <PARAGRAPH tagName="p" textIndent="" marginLeft=""><![CDATA[대조군이 있는 임상시험으로써, ADHD 환자가 이 약을 얼마나 장기간 사용할 수 있는지 확인된 임상시험은 없다. 그러나, ADHD의 약물학적 치료가 장기간에 걸쳐 필요하다는 사실은 일반적으로 인정되고 있다.]]></PARAGRAPH>\r\n      <PARAGRAPH tagName="p" textIndent="" marginLeft=""><![CDATA[7주 이상의 장기간 사용에 대한 이 약의 유효성을 평가한 대조군이 있는 임상시험은 수행되지 않았다. ADHD 환자에게 이 약을 장기간 처방하는 경우, 약물 치료를 일시적으로 중단하고 환자의 사회 기능을 평가하는 시험을 통해, 이 약의 장기간 사용에 대한 유효성을 정기적으로 재평가하도록 한다.]]></PARAGRAPH>\r\n    </ARTICLE>\r\n    <ARTICLE title="5) 용량 감소 및 투약 중단">\r\n      <PARAGRAPH tagName="p" textIndent="" marginLeft=""><![CDATA[증상이 악화되거나 다른 이상반응을 보이는 경우, 용량을 감소해야 하며, 필요한 경우에는 이 약의 투약을 중단한다.]]></PARAGRAPH>\r\n      <PARAGRAPH tagName="p" textIndent="" marginLeft=""><![CDATA[적절한 용량으로 조정한 뒤에도 한 달 동안 증상이 개선되지 않는다면, 이 약의 투약을 중단한다.]]></PARAGRAPH>\r\n    </ARTICLE>\r\n  </SECTION>\r\n</DOC>',
    PN_DOC_DATA: null,
    MAIN_ITEM_INGR:
        "[M223025]메틸페니데이트염산염|[M223025]메틸페니데이트염산염|[M223025]메틸페니데이트염산염",
    INGR_NAME:
        "[M040426]염화나트륨|[M040511]인산|[M040567]카르나우바납|[M051756]포비돈|[M051756]포비돈|[M051756]포비돈|[M082190]황색산화철|[M085294]부틸화히드록시톨루엔|[M085294]부틸화히드록시톨루엔|[M085294]부틸화히드록시톨루엔|[M089794]폴록사머188|[M102967]히프로멜로오스|[M203374]스테아르산|[M203374]스테아르산|[M203374]스테아르산|[M209570]오파드라이투명(YS-1-19025-A)|[M220524]오파드라이II흰색(Y-30-18037)|[M227647]녹색산화철(PB-1581)|[M250952]숙신산|[M250952]숙신산|[M253521]산화폴리에틸렌|[M253521]산화폴리에틸렌|[M253521]산화폴리에틸렌|[M253821]아세트산셀룰로오스(398-10)",
    ATC_CODE: "N06BA04",
    ITEM_ENG_NAME: "CONCERTA OROS Tablet 36mg",
    ENTP_ENG_NAME: "Janssen Korea Ltd.",
    MAIN_INGR_ENG: "Methylphenidate Hydrochloride",
    BIZRNO: "1208111440",
    RARE_DRUG_YN: "N",
    DATA_PROTECT_START_DATE: null,
    DATA_PROTECT_END_DATE: null,
};
