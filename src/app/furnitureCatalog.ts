// 가구 목록 (2026-10-27, 자료/계획/가구시스템.txt · 자료/가구/이름가격참고표.png, 사용자와 정한 이름·가격).
// - 그림: public/assets/ui/furniture/items/<파일> (원본 자료/가구/가구, 비밀기지 도트 16px = 목장 1칸).
//   트로피는 trophies/trophy_<리그>.png (자료/가구/트로피2 고해상도를 192×384 로 줄인 것, 1×2칸에 맞춰 그린다).
// - 크기는 목장 칸(포켓몬 한 칸 = 96 세계 px). 그림은 원본 16px 을 ×6 으로 그리고, 잘라낸 여백(ox, oy)만큼 띄운다.
// - 놓는 규칙 (src/app/decor.ts):
//   · 매트: 바닥처럼 깔린다. 포켓몬이 위를 걷고, 그 위에 어떤 가구든 놓을 수 있다.
//   · 작은 물건(작은 인형·쿠션·포스터·풍선·고리·트로피): 땅이나 책상 위. 땅에 두면 쿠션만 밟고 지나가고 나머지는 장애물.
//   · 그 밖(의자·책상·화분·큰 인형·장식품): 장애물. 책상 위에는 작은 물건을 올릴 수 있다.
// - 트로피는 상점에서 팔지 않는다 — 리그 1·2위(브레이브는 1위만) 입상으로만 받는다.
import type { LeagueId } from './league';

export type FurnitureCategory = '매트' | '의자' | '책상' | '쿠션' | '포스터' | '화분' | '인형' | '큰 인형' | '장식품' | '트로피';
export const FURNITURE_CATEGORIES: FurnitureCategory[] = ['매트', '의자', '책상', '쿠션', '포스터', '화분', '인형', '큰 인형', '장식품', '트로피'];

export interface FurnitureDef {
  id: string;
  /** 그림 파일 (public/assets/ui/furniture/ 아래 경로) */
  file: string;
  name: string;
  category: FurnitureCategory;
  /** 0 이면 팔지 않는다 (트로피) */
  price: number;
  /** 크기 (목장 칸) */
  w: number;
  h: number;
  /** 잘라낸 여백 (원본 px) */
  ox: number;
  oy: number;
}

/** 원본 1px → 세계 px (16px = 96 세계 px = 목장 1칸) */
export const FURNITURE_SCALE = 6;
/** 바닥 타일 한 칸 값 */
export const FLOOR_TILE_PRICE = 100;

type Row = [string, string, string, FurnitureCategory, number, number, number, number, number];
const ROWS: Row[] = [
  // id, 파일, 이름, 분류, 가격, 가로칸, 세로칸, 그림 여백(x, y, 원본 px)
  ['f001', '001_small_tiles_tile_r1_01.webp', '피카쿠션 1', '쿠션', 2000, 1, 1, 0, 0],
  ['f002', '002_small_tiles_tile_r1_02.webp', '피카쿠션 2', '쿠션', 2000, 1, 1, 0, 0],
  ['f003', '003_small_tiles_tile_r1_03.webp', '피카쿠션 3', '쿠션', 2000, 1, 1, 0, 0],
  ['f004', '004_small_tiles_tile_r1_04.webp', '볼쿠션 1', '쿠션', 2000, 1, 1, 0, 0],
  ['f005', '005_small_tiles_tile_r1_05.webp', '볼쿠션 2', '쿠션', 2000, 1, 1, 0, 0],
  ['f006', '006_small_tiles_tile_r1_06.webp', '볼쿠션 3', '쿠션', 2000, 1, 1, 0, 0],
  ['f007', '007_small_tiles_tile_r1_07.webp', '물쿠션 1', '쿠션', 2000, 1, 1, 0, 0],
  ['f008', '008_small_tiles_tile_r1_08.webp', '물쿠션 2', '쿠션', 2000, 1, 1, 0, 0],
  ['f009', '009_small_tiles_tile_r1_09.webp', '물쿠션 3', '쿠션', 2000, 1, 1, 0, 0],
  ['f010', '010_small_tiles_tile_r1_10.webp', '풀쿠션 1', '쿠션', 2000, 1, 1, 0, 0],
  ['f011', '011_small_tiles_tile_r1_11.webp', '풀쿠션 2', '쿠션', 2000, 1, 1, 0, 0],
  ['f012', '012_small_tiles_tile_r1_12.webp', '풀쿠션 3', '쿠션', 2000, 1, 1, 0, 0],
  ['f013', '013_small_tiles_tile_r1_13.webp', '불꽃쿠션 1', '쿠션', 2000, 1, 1, 0, 0],
  ['f014', '014_small_tiles_tile_r1_14.webp', '불꽃쿠션 2', '쿠션', 2000, 1, 1, 0, 0],
  ['f015', '015_small_tiles_tile_r1_15.webp', '불꽃쿠션 3', '쿠션', 2000, 1, 1, 0, 0],
  ['f016', '016_small_tiles_tile_r2_01.webp', '다이아쿠션 1', '쿠션', 2000, 1, 1, 0, 0],
  ['f017', '017_small_tiles_tile_r2_02.webp', '다이아쿠션 2', '쿠션', 2000, 1, 1, 0, 0],
  ['f018', '018_small_tiles_tile_r2_03.webp', '다이아쿠션 3', '쿠션', 2000, 1, 1, 0, 0],
  ['f019', '019_small_tiles_tile_r2_04.webp', '둥근쿠션 1', '쿠션', 2000, 1, 1, 0, 0],
  ['f020', '020_small_tiles_tile_r2_05.webp', '둥근쿠션 2', '쿠션', 2000, 1, 1, 0, 0],
  ['f021', '021_small_tiles_tile_r2_06.webp', '둥근쿠션 3', '쿠션', 2000, 1, 1, 0, 0],
  ['f022', '022_small_tiles_tile_r2_07.webp', '빙글빙글쿠션 1', '쿠션', 2000, 1, 1, 0, 0],
  ['f023', '023_small_tiles_tile_r2_08.webp', '빙글빙글쿠션 2', '쿠션', 2000, 1, 1, 0, 0],
  ['f024', '024_small_tiles_tile_r2_09.webp', '빙글빙글쿠션 3', '쿠션', 2000, 1, 1, 0, 0],
  ['f025', '025_small_tiles_tile_r2_10.webp', '지그제구쿠션 1', '쿠션', 2000, 1, 1, 0, 0],
  ['f026', '026_small_tiles_tile_r2_11.webp', '지그제구쿠션 2', '쿠션', 2000, 1, 1, 0, 0],
  ['f027', '027_small_tiles_tile_r2_12.webp', '지그제구쿠션 3', '쿠션', 2000, 1, 1, 0, 0],
  ['f028', '028_small_tiles_tile_r2_13.webp', '볼포스터', '포스터', 1000, 1, 1, 1, 2],
  ['f029', '029_small_tiles_tile_r2_14.webp', '귀여운포스터', '포스터', 1000, 1, 1, 1, 2],
  ['f030', '030_small_tiles_tile_r2_15.webp', '초록포스터', '포스터', 1000, 1, 1, 1, 2],
  ['f031', '031_furniture_pink_stool.webp', '작은의자', '의자', 2000, 1, 1, 0, 2],
  ['f032', '032_furniture_wood_chair.webp', '낡은의자', '의자', 2000, 1, 1, 0, 2],
  ['f033', '033_furniture_television.webp', '예쁜의자', '의자', 6000, 1, 1, 0, 2],
  ['f034', '034_plants_red_flower_pot.webp', '붉은화분', '화분', 3000, 1, 2, 0, 2],
  ['f035', '035_rugs_star.webp', '번개매트', '매트', 4000, 3, 3, 0, 0],
  ['f036', '036_rugs_blue_horizontal.webp', '파도타기매트 (가로)', '매트', 4000, 3, 3, 0, 0],
  ['f037', '037_rugs_blue_vertical.webp', '파도타기매트 (세로)', '매트', 4000, 3, 3, 0, 0],
  ['f038', '038_rugs_heart.webp', '헤롱헤롱매트', '매트', 4000, 3, 3, 0, 0],
  ['f039', '039_rugs_green_round.webp', '압정뿌리기매트', '매트', 4000, 3, 3, 0, 0],
  ['f040', '040_rugs_stone.webp', '땅가르기매트', '매트', 4000, 3, 3, 0, 0],
  ['f041', '041_rugs_purple_vertical.webp', '눈싸라기매트 (세로)', '매트', 4000, 3, 3, 0, 0],
  ['f042', '042_rugs_purple_horizontal.webp', '눈싸라기매트 (가로)', '매트', 4000, 3, 3, 0, 0],
  ['f043', '043_rugs_orange.webp', '불대문자매트', '매트', 4000, 3, 3, 0, 0],
  ['f044', '044_wall_art_brown_pokemon_picture.webp', '바다포스터', '포스터', 1500, 2, 1, 3, 0],
  ['f045', '045_wall_art_blue_pokemon_picture.webp', '하늘포스터', '포스터', 1500, 2, 1, 2, 2],
  ['f046', '046_plants_broadleaf_tree.webp', '큰화분', '화분', 5000, 2, 2, 0, 1],
  ['f047', '047_plants_pink_flower_pot.webp', '예쁜꽃', '화분', 3000, 1, 2, 0, 1],
  ['f048', '048_plants_green_leaf_pot.webp', '열대식물화분', '화분', 3000, 1, 2, 0, 1],
  ['f049', '049_furniture_wood_table.webp', '낡은책상', '책상', 6000, 2, 2, 0, 0],
  ['f050', '050_furniture_metal_table.webp', '무거운책상', '책상', 6000, 2, 2, 0, 0],
  ['f051', '051_furniture_grass_table.webp', '편안한책상', '책상', 6000, 2, 2, 0, 0],
  ['f052', '052_furniture_blue_table_large.webp', '예쁜책상', '책상', 8000, 3, 3, 0, 0],
  ['f053', '053_furniture_blue_table_small.webp', '예쁜책상 (작은)', '책상', 4000, 2, 2, 0, 0],
  ['f054', '054_furniture_stone_table_large.webp', '단단한책상', '책상', 9000, 3, 3, 0, 0],
  ['f055', '055_furniture_stone_table_small.webp', '단단한책상 (작은)', '책상', 4500, 2, 2, 0, 0],
  ['f056', '056_wall_art_fire_face.webp', '빨간포스터', '포스터', 1000, 1, 1, 1, 2],
  ['f057', '057_wall_art_blue_face.webp', '파란포스터', '포스터', 1000, 1, 1, 0, 1],
  ['f058', '058_wall_art_dark_pokemon_pair.webp', '긴포스터', '포스터', 1500, 2, 1, 1, 1],
  ['f059', '059_wall_art_yellow_pokemon_group.webp', '피카포스터', '포스터', 1500, 2, 1, 0, 2],
  ['f060', '060_furniture_pokeball_chair.webp', '포켓몬의자', '의자', 2000, 1, 1, 0, 2],
  ['f061', '061_furniture_orange_stool.webp', '무거운의자', '의자', 2000, 1, 1, 0, 2],
  ['f062', '062_furniture_stone_stool.webp', '단단한의자', '의자', 2000, 1, 1, 0, 2],
  ['f063', '063_furniture_metal_stool.webp', '철제의자', '의자', 2000, 1, 1, 1, 0],
  ['f064', '064_furniture_wood_desk_large.webp', '캠프책상', '책상', 9000, 3, 3, 0, 0],
  ['f065', '065_furniture_wood_desk_small.webp', '캠프책상 (작은)', '책상', 4500, 2, 2, 0, 0],
  ['f066', '066_furniture_brick_desk_large.webp', '벽돌책상', '책상', 9000, 3, 3, 0, 0],
  ['f067', '067_furniture_brick_desk_small.webp', '벽돌책상 (작은)', '책상', 4500, 2, 2, 0, 0],
  ['f068', '068_plants_round_tree.webp', '아주멋진화분', '화분', 5000, 2, 2, 0, 0],
  ['f069', '069_plants_flower_cluster.webp', '화려한화분', '화분', 5000, 2, 2, 0, 4],
  ['f070', '070_furniture_blue_cabinet.webp', '파란벽돌', '장식품', 500, 1, 2, 0, 0],
  ['f071', '071_furniture_red_cabinet.webp', '빨간벽돌', '장식품', 500, 1, 2, 0, 0],
  ['f072', '072_furniture_grass_stool.webp', '편안한의자', '의자', 2000, 1, 1, 0, 2],
  ['f073', '073_furniture_round_gold_stool.webp', '캠프의자', '의자', 2000, 1, 1, 0, 2],
  ['f074', '074_furniture_brick_stool.webp', '벽돌의자', '의자', 2000, 1, 1, 0, 2],
  ['f075', '075_furniture_square_gold_stool.webp', '작은책상', '책상', 3000, 1, 1, 0, 0],
  ['f076', '076_furniture_pokeball_cushion.webp', '포켓몬책상', '책상', 3000, 1, 1, 0, 0],
  ['f077', '077_furniture_crown_stool.webp', '왕관의자', '의자', 3000, 1, 1, 1, 1],
  ['f078', '078_furniture_pink_console.webp', '분홍 콘솔', '책상', 3000, 1, 1, 1, 1],
  ['f079', '079_wall_art_blue_symbol.webp', '점프매트', '매트', 2000, 1, 1, 0, 1],
  ['f080', '080_wall_art_yellow_spiral.webp', '빙글빙글매트', '매트', 2000, 1, 1, 0, 1],
  ['f081', '081_wall_art_purple_cross.webp', '반짝반짝매트', '매트', 2000, 1, 1, 0, 1],
  ['f082', '082_furniture_yellow_cabinet.webp', '노란벽돌', '장식품', 500, 1, 2, 0, 0],
  ['f083', '083_furniture_yellow_chair.webp', '금상패', '장식품', 10000, 1, 2, 0, 9],
  ['f084', '084_furniture_orange_chair.webp', '은상패', '장식품', 5000, 1, 2, 0, 9],
  ['f085', '085_furniture_gold_pedestal.webp', '모래장식품', '장식품', 3000, 1, 2, 0, 0],
  ['f086', '086_furniture_blue_ornament.webp', '유리장식', '장식품', 5000, 1, 2, 0, 0],
  ['f087', '087_wall_art_musical_note.webp', '악보매트', '매트', 500, 1, 1, 0, 1],
  ['f088', '088_furniture_glass_cabinet.webp', '부서지는문', '장식품', 3000, 1, 2, 0, 5],
  ['f089', '089_furniture_round_dark_table.webp', '타이어', '장식품', 2000, 2, 2, 0, 0],
  ['f090', '090_decorations_blue_ball.webp', '파란풍선', '장식품', 500, 1, 1, 2, 1],
  ['f091', '091_decorations_red_ball.webp', '빨간풍선', '장식품', 500, 1, 1, 2, 1],
  ['f092', '092_decorations_yellow_ball.webp', '노란풍선', '장식품', 500, 1, 1, 2, 1],
  ['f093', '093_small_dolls_doll_192_224.webp', '아차모인형', '인형', 3000, 1, 1, 1, 0],
  ['f094', '094_small_dolls_doll_208_224.webp', '나무지기인형', '인형', 3000, 1, 1, 1, 1],
  ['f095', '095_small_dolls_doll_224_224.webp', '물짱이인형', '인형', 3000, 1, 1, 1, 0],
  ['f096', '096_small_dolls_doll_240_224.webp', '도토링인형', '인형', 3000, 1, 1, 0, 0],
  ['f097', '097_small_dolls_green_character.webp', '켈리몬인형 2', '인형', 3000, 1, 1, 1, 0],
  ['f098', '098_small_dolls_doll_144_240.webp', '해골몽인형', '인형', 3000, 1, 1, 0, 0],
  ['f099', '099_small_dolls_doll_160_240.webp', '꼴깍몬인형', '인형', 3000, 1, 1, 1, 1],
  ['f100', '100_small_dolls_doll_176_240.webp', '오뚝군인형', '인형', 3000, 1, 1, 0, 2],
  ['f101', '101_small_dolls_doll_192_240.webp', '피카츄인형', '인형', 3000, 1, 1, 1, 1],
  ['f102', '102_small_dolls_doll_208_240.webp', '피츄인형', '인형', 3000, 1, 1, 2, 2],
  ['f103', '103_small_dolls_doll_224_240.webp', '파비코인형', '인형', 3000, 1, 1, 0, 1],
  ['f104', '104_small_dolls_doll_240_240.webp', '푸린인형', '인형', 3000, 1, 1, 1, 2],
  ['f105', '105_large_dolls_snorlax.webp', '잠만보인형', '큰 인형', 10000, 2, 2, 0, 1],
  ['f106', '106_large_dolls_lapras.webp', '라프라스인형', '큰 인형', 10000, 2, 2, 0, 2],
  ['f107', '107_large_dolls_wailmer.webp', '고래왕자인형', '큰 인형', 10000, 2, 2, 0, 2],
  ['f108', '108_large_dolls_rhydon.webp', '코뿌리인형', '큰 인형', 10000, 2, 2, 3, 0],
  ['f109', '109_small_dolls_doll_144_256.webp', '토게피인형', '인형', 3000, 1, 1, 2, 2],
  ['f110', '110_small_dolls_doll_160_256.webp', '브케인인형', '인형', 3000, 1, 1, 2, 1],
  ['f111', '111_small_dolls_doll_176_256.webp', '치코리타인형', '인형', 3000, 1, 1, 2, 0],
  ['f112', '112_small_dolls_doll_192_256.webp', '리아코인형', '인형', 3000, 1, 1, 0, 0],
  ['f113', '113_small_dolls_doll_208_256.webp', '나옹인형', '인형', 3000, 1, 1, 0, 0],
  ['f114', '114_small_dolls_doll_224_256.webp', '삐삐인형', '인형', 3000, 1, 1, 1, 1],
  ['f115', '115_small_dolls_doll_240_256.webp', '메타몽인형', '인형', 3000, 1, 1, 0, 3],
  ['f116', '116_small_dolls_doll_128_272.webp', '마릴리인형', '인형', 3000, 1, 1, 0, 0],
  ['f117', '117_small_dolls_doll_144_272.webp', '마릴인형', '인형', 3000, 1, 1, 1, 1],
  ['f118', '118_small_dolls_doll_160_272.webp', '루리리인형', '인형', 3000, 1, 1, 2, 2],
  ['f119', '119_small_dolls_doll_176_272.webp', '연꽃몬인형', '인형', 3000, 1, 1, 1, 0],
  ['f120', '120_small_dolls_doll_192_272.webp', '마자인형', '인형', 3000, 1, 1, 0, 0],
  ['f121', '121_small_dolls_doll_208_272.webp', '에나비인형', '인형', 3000, 1, 1, 3, 1],
  ['f122', '122_small_dolls_doll_224_272.webp', '피카츄인형 2', '인형', 3000, 1, 1, 0, 1],
  ['f123', '123_small_dolls_doll_240_272.webp', '루리리인형 2', '인형', 3000, 1, 1, 1, 3],
  ['f124', '124_large_dolls_venusaur.webp', '이상해꽃인형', '큰 인형', 10000, 2, 2, 0, 0],
  ['f125', '125_large_dolls_charizard.webp', '리자몽인형', '큰 인형', 10000, 2, 2, 1, 0],
  ['f126', '126_large_dolls_blastoise.webp', '거북왕인형', '큰 인형', 10000, 2, 2, 2, 1],
  ['f127', '127_large_dolls_regirock.webp', '레지락인형', '큰 인형', 15000, 2, 2, 1, 1],
  ['f128', '128_large_dolls_regice.webp', '레지아이스인형', '큰 인형', 15000, 2, 2, 1, 1],
  ['f129', '129_large_dolls_registeel.webp', '레지스틸인형', '큰 인형', 15000, 2, 2, 1, 2],
  ['f130', '130_wall_art_heart_picture.webp', '키스포스터', '포스터', 3000, 1, 1, 1, 0],
  ['f131', '131_wall_art_moon_picture.webp', '달포스터', '포스터', 1000, 1, 1, 0, 0],
  ['f132', '132_small_dolls_dusclops.webp', '미라몽인형', '인형', 3000, 1, 2, 0, 11],
  ['f133', '133_small_dolls_jirachi.webp', '뮤인형', '인형', 3000, 1, 2, 1, 3],
  ['f134', '134_small_dolls_doll_192_304.webp', '포챠나인형', '인형', 3000, 1, 1, 0, 0],
  ['f135', '135_small_dolls_doll_208_304.webp', '에나비인형 2', '인형', 3000, 1, 1, 2, 1],
  ['f136', '136_small_dolls_doll_0_320.webp', '킬리아인형', '인형', 3000, 1, 1, 2, 0],
  ['f137', '137_small_dolls_doll_16_320.webp', '갈모매인형', '인형', 3000, 1, 1, 0, 5],
  ['f138', '138_small_dolls_doll_32_320.webp', '지그제구리인형', '인형', 3000, 1, 1, 1, 0],
  ['f139', '139_small_dolls_doll_48_320.webp', '켈리몬인형', '인형', 3000, 1, 1, 1, 0],
  ['f140', '140_large_dolls_groudon.webp', '그란돈인형', '큰 인형', 20000, 2, 2, 0, 0],
  ['f141', '141_large_dolls_kyogre.webp', '가이오가인형', '큰 인형', 20000, 2, 2, 0, 2],
  ['f142', '142_large_dolls_deoxys.webp', '테오키스인형', '큰 인형', 20000, 2, 2, 3, 2],
  ['f143', '143_large_dolls_latias.webp', '라티아스인형', '큰 인형', 20000, 2, 2, 0, 1],
  ['f144', '144_large_dolls_latios.webp', '라티오스인형', '큰 인형', 20000, 2, 2, 1, 1],
  ['f145', '145_large_dolls_lugia.webp', '루기아인형', '큰 인형', 20000, 2, 2, 5, 8],
  ['f146', '146_plants_small_tree_variant_1.webp', '묘목 1', '화분', 1000, 1, 2, 0, 12],
  ['f147', '147_plants_small_tree_variant_2.webp', '묘목 2', '화분', 1000, 1, 2, 0, 11],
  ['f148', '148_plants_small_tree_variant_3.webp', '묘목 3', '화분', 1000, 1, 2, 0, 12],
  ['f149', '149_plants_small_tree_variant_4.webp', '묘목 4', '화분', 1000, 1, 2, 0, 11],
  ['f150', '150_decorations_pink_round_variant_1.webp', '분홍고리 1', '장식품', 500, 1, 1, 0, 0],
  ['f151', '151_decorations_pink_round_variant_2.webp', '분홍고리 2', '장식품', 500, 1, 1, 0, 0],
  ['f152', '152_decorations_pink_round_variant_3.webp', '분홍고리 3', '장식품', 500, 1, 1, 0, 0],
  ['f153', '153_large_dolls_ho_oh.webp', '칠색조인형', '큰 인형', 20000, 2, 2, 5, 8],
  ['f154', '154_large_dolls_rayquaza.webp', '레쿠쟈인형', '큰 인형', 20000, 2, 3, 0, 9],
];

/** 리그 트로피 (1·2위, 브레이브는 1위만) */
export const TROPHY_ID: Record<LeagueId, string> = {
  junior: 'trophy_junior',
  super: 'trophy_super',
  hyper: 'trophy_hyper',
  master: 'trophy_master',
  brave: 'trophy_brave',
};
const TROPHY_NAMES: Record<LeagueId, string> = {
  junior: '주니어 리그 트로피',
  super: '슈퍼 리그 트로피',
  hyper: '하이퍼 리그 트로피',
  master: '마스터 리그 트로피',
  brave: '브레이브 리그 트로피',
};

/** 온라인 리그 시즌 보상 가구 [id, 파일, 이름, 분류, 가로, 세로] */
export const ONLINE_REWARD_ROWS: Array<[string, string, string, FurnitureCategory, number, number]> = [
  ['online_trophy_1', 'online_trophy_1.png', '온라인 리그 1등 트로피', '트로피', 1, 2],
  ['online_trophy_2', 'online_trophy_2.png', '온라인 리그 2등 트로피', '트로피', 1, 2],
  ['online_trophy_3', 'online_trophy_3.png', '온라인 리그 3등 트로피', '트로피', 1, 2],
  ['online_statue', 'online_statue.png', '견고라스 동상', '장식품', 2, 4],
];

export const FURNITURE: FurnitureDef[] = [
  ...ROWS.map(([id, file, name, category, price, w, h, ox, oy]) => ({ id, file: `items/${file}`, name, category, price, w, h, ox, oy })),
  ...(Object.keys(TROPHY_ID) as LeagueId[]).map((league) => ({
    id: TROPHY_ID[league],
    file: `trophies/trophy_${league}.png`,
    name: TROPHY_NAMES[league],
    category: '트로피' as const,
    price: 0,
    w: 1,
    h: 2,
    ox: 0,
    oy: 0,
  })),
  // 온라인 리그 시즌 보상 (2026-10-30, 비매품): 자료/item/시즌보상 → scripts/season-reward-furniture.cjs 로 줄인 trophies/online_*.png
  // 트로피 1×2칸 · 견고라스 동상 2×4칸(큰 장식품이라 장애물). 개발자 모드 '온라인 리그' 보상표에서 구간마다 준다.
  ...ONLINE_REWARD_ROWS.map(([id, file, name, category, w, h]) => ({ id, file: `trophies/${file}`, name, category, price: 0, w, h, ox: 0, oy: 0 })),
];

const BY_ID = new Map(FURNITURE.map((def) => [def.id, def]));

export function furnitureDef(id: string): FurnitureDef | undefined {
  return BY_ID.get(id);
}

export type FurnitureKind = 'mat' | 'small' | 'object';

/** 놓는 층: 매트 · 작은 물건(책상 위에도) · 그 밖 */
export function furnitureKind(def: FurnitureDef): FurnitureKind {
  if (def.category === '매트') return 'mat';
  if (['쿠션', '인형', '포스터', '트로피'].includes(def.category)) return 'small';
  // 장식품 중 1칸짜리(풍선·고리)는 작은 물건
  if (def.category === '장식품' && def.w === 1 && def.h === 1) return 'small';
  return 'object';
}

/** 땅에 두었을 때 포켓몬이 밟고 지나가는지 (매트·쿠션) */
export function furnitureWalkable(def: FurnitureDef): boolean {
  return def.category === '매트' || def.category === '쿠션';
}

/** 위에 작은 물건을 올릴 수 있는지 (책상) */
export function furnitureSurface(def: FurnitureDef): boolean {
  return def.category === '책상';
}
