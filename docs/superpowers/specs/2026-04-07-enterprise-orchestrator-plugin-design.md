# Design: Enterprise AI orchestrator plugin (multi-IDE)

**Status:** Schváleno pro přechod na implementační plán (writing-plans)  
**Datum:** 2026-04-07  
**Implementation plan:** `docs/superpowers/plans/2026-04-07-enterprise-orchestrator-plugin.md`  
**Zdroje:** Výzkumný report (Superpowers, Compound Engineering, BMad, God Mode/Termo), baseline [obra/superpowers](https://github.com/obra/superpowers) (kopie bez GitHub forku, s licenční atribucí)

## 1. Cíl a rozsah

### 1.1 Cíl

Vybudovat **vlastní plugin / sada artefaktů** (skills, agents, hooks, rules) pro základní AI vývojová prostředí **Cursor, Claude (Code), Codex, Gemini CLI**, která:

- vynucuje **chronologický životní cyklus** (spec před kódem, plán před exekucí, validace před merge);
- kombinuje **procesní disciplínu Superpowers** (subagenti, worktrees, TDD RED-GREEN-REFACTOR) s **podnikovými branami** z výzkumu (adversariální review, bezpečnost, a11y, dokumentace);
- je **distribuovatelná přes jeden manifest** a sync do jednotlivých platforem;
- vynucuje **git workflow** (všechna práce na pojmenované větvi, PR životní cyklus, chování při startu session) — viz §3.

### 1.2 Profil B (zvoleno)

**Plná vize co nejdřív:** adversariální review dokumentů a kódu, bezpečnostní klastr, hybridní přístupnost (axe-core + Playwright + specializované role), synchronizace/koherence dokumentace — i za cenu vyšší složitosti a tokenů.

### 1.3 Ne-cíle (pro tuto fázi specifikace)

- Nahrazení CI/CD pipeline externími službami mimo repo (jen vazby a šablony v repo).
- Záruka 1:1 feature parity všech hooků na všech platformách tam, kde platforma hook nepodporuje — v takovém případě **fallback** přes skills + explicitní checklist v rules.

## 2. Architektura: Rules, Skills, Agents, Hooks, Manifest

### 2.1 Rules (statický kontext)

- Kořenové a případně vrstvené soubory (**AGENTS.md, CLAUDE.md, GEMINI.md** a ekvivalenty), které daný nástroj načítá: stack, vrstvy architektury, bezpečnostní minimum, jazyk komunikace, odkaz na manifest.
- **Ústavní** dokument pro konkrétní aplikační repo (greenfield) generuje inicializace; u brownfield se doplňuje po mapování.

### 2.2 Skills (procedury)

- **Baseline:** workflow skills odvozené od Superpowers (brainstorming, writing-plans, test-driven-development, subagent-driven-development / executing-plans, worktrees, code review, finishing branch, atd.).
- **Rozšíření:** skills pro adversariální review speců, brownfield mapu (graf + signatury), bezpečnostní playbook (OWASP + agentická rizika), dokumentační sync, a11y playbook (nástroje + role).
- Každý skill definuje: **trigger**, vstupy/výstupy, **tvrdé zákazy** ve fázi (např. žádná implementace před schválením spec).

### 2.3 Agents (subagenti)

- Definice podle validační matice výzkumu: kvalita/architektura, testování/správnost, bezpečnost, a11y, dokumentace; plus **adversarial-document-reviewer**, **feasibility-reviewer**, **product-lens-reviewer**.
- U každého agenta: **úzký allowlist nástrojů**, vstupní artefakt (PRD, plán, diff), strukturovaný výstup (severity, pass/fail, konkrétní nápravy).

### 2.4 Hooks (události)

- Tam kde platforma umožňuje: **PreToolUse / PostToolUse**, před commitem, před dokončením úkolu — vynucení levnějších kontrol před LLM validátory, blokace rizikových operací (tajemství, podezřelé skripty).
- Kde hook chybí: stejná pravidla jako **povinný krok ve skillu** (nelze „přeskočit“ bez explicitního human override v manifestu — mimo scope defaultního profilu B).

### 2.5 Manifest orchestrátoru

- Jeden **zdroj pravdy** v kořeni pluginu (název např. `orchestrator-manifest.yaml`): zapnuté skills, seznam agentů, hook mapování, prahy (např. confidence pro a11y změny dle výzkumu: doporučení > 90 %, automatická aplikace oprav ≥ 95 % tam, kde to dává smysl).
- **Profil B:** všechny validační moduly defaultně zapnuty; limity souběhu a agregace jsou konfigurovatelné proti tokenovému nákladu.

## 3. Git workflow a pull requesty

Tato vrstva je **součástí rules i skills** (např. onboarding session, finishing branch): bez dodržení nelze považovat práci za dokončenou v souladu s orchestrátorem.

### 3.1 Vše na větvi

- **Veškeré změny** v repozitáři — včetně **tvorby a úprav specifikací**, plánů, dokumentace a jiných artefaktů — probíhají **vždy na příslušné feature/fix/chore/release větvi**, nikoli přímo na chráněných baseline větvích (`main`, `master`, `test` dle projektu).
- Merge na baseline je **výhradně přes schválený PR** (viz §3.3).

### 3.2 Pojmenování větví

| Prefix | Účel |
|--------|------|
| `feature/*` | Nová funkcionalita nebo větší změna chování |
| `fix/*` | Opravy chyb |
| `chore/*` | Údržba, refaktoring bez změny produktového chování, tooling, sync |
| `release/*` | Příprava / označení vydání nové verze |

Název za lomítkem je **stručný, ASCII, odvozený z úkolu** (např. `feature/orchestrator-manifest-sync`).

### 3.3 Životní cyklus pull requestu

- Po **každé úpravě reprezentované commitem** na pracovní větvi: pokud pro danou větev **ještě neexistuje PR**, agent **založí PR** (proti výchozí baseline — typicky `main`). Tím pádem neexistuje dlouhodobá práce na větvi bez sledovatelného PR.
- Nový PR je nejprve v **draft** stavu.
- Po doběhnutí implementace a interních reviews (validační agenti / lidský review dle procesu) se PR **přepne z draftu na otevřený** (non-draft) k finálnímu schválení a merge.

### 3.4 Start chat session a výběr větve

**Baseline větve** pro účely tohoto pravidla: `main`, `master` nebo `test` — podle toho, které v daném repozitáři existují a co je dohodnutá integrační větev (v rules repozitáře se uvede přesný seznam).

1. **Uživatel není** na `main` / `master` / `test`:  
   Agent **musí před prací** položit otázku: pokračovat **na stávající větvi**, nebo **vytvořit novou větev z baseline** (např. `main`) a přepnout se na ni? Bez odpovědi nezačne měnit soubory.

2. **Uživatel je** na `main` / `master` / `test`:  
   Agent **automaticky založí novou větev** s prefixem dle typu úkolu (§3.2) a **stručným názvem odvozeným od zadání** uživatele, poté na ní pracuje.

### 3.5 Vazba na Superpowers

- Skill **using-git-worktrees** / **finishing-a-development-branch** zůstává kompatibilní: worktree = izolace pracovního stromu; **pojmenování větví a PR pravidla** z této sekce mají přednost tam, kde se liší od generického popisu v upstream šabloně.

## 4. Životní cyklus a brány

| Fáze | Obsah | Brána před postupem |
|------|--------|---------------------|
| 1 | Brainstorming → PRD/spec, zákaz kódu | adversarial-document-reviewer |
| 2 | Greenfield init nebo brownfield mapa + kontrola docs vs kód | Schválený PRD + pokrytí dotčeného rozsahu mapou |
| 3 | Detailní implementační plán | feasibility-reviewer **a** product-lens-reviewer |
| 4 | Worktrees + subagenti + TDD | Po bloku: paralelní validace (viz §5) s limitem souběhu a agregací |
| Závěr | Compound-fáze: ponaučení do repo, update odkazů | Volitelná kalibrace manifestu/rules pouze kontrolovaně a verzovatelně |

## 5. Validační ekosystém (pět pilířů)

Shrnutí odpovědností (detailní rozpad bude v implementačním plánu jako konkrétní agent/skills soubory):

1. **Kvalita a architektura** — soulad s rules, vrstvy, složitost, „AI slop“, integrita datové vrstvy kde relevantní.
2. **Testování a správnost** — smysl testů před kódem, correctness, adversariální zkoušení hranic (fuzz/stress konceptuálně).
3. **Kybernetická bezpečnost** — OWASP / AST10, supply chain (audit závislostí), stack-specifické konfigurace, AI-generační typické chyby (crypto, tajemství).
4. **Přístupnost** — @axe-core/playwright kde je UI; specializované role (keyboard, ARIA, kontrast); scope protection proti nechtěným širším změnám.
5. **Dokumentace** — obousměrné odkazy, terminologie, detekce nezdokumentovaných změn vs PRD.

**Agregace:** deduplikace nálezů a confidence gating (inspirace Compound) pro snížení šumu a nákladů oproti nekoordinovanému paralelnímu spuštění desítek stejných kontrol.

## 6. Multi-IDE balení a sync

### 6.1 Struktura repozitáře pluginu

- **Sdílené jádro:** skills, agent šablony, společná dokumentace hook sémantiky.
- **Platformní adresáře:** Cursor (plugin / rules), Claude (`.claude-plugin` nebo marketplace ekvivalent), Codex (`.codex` dle dokumentace projektu), Gemini (`gemini-extension.json` a související).

### 6.2 Sync skript

- Čte manifest, generuje / kopíruje artefakty do konvencí jednotlivých platforem, základní validace integrity (chybějící soubory, neplatné reference).

### 6.3 Provenience

- Kód a texty odvozené od Superpowers: **MIT LICENSE** a viditelná atribuce v README pluginu; žádný závazek k GitHub fork workflow.

## 7. Rizika a mitigace

| Riziko | Mitigace |
|--------|----------|
| Tokenový náklad paralelních validátorů | Limity souběhu, tiering (levné před drahými), agregace |
| Fragmentace chování mezi IDE | Jeden manifest + sync + smoke checklist po release |
| Hooks nejsou všude | Duplicitní vynucení kritických kroků ve skills |
| Příliš častá automatická změna CLAUDE.md | Kalibrace jen jako reviewovaný PR / explicitní krok |
| Práce na špatné větvi nebo omyl „pokračuju v cizí feature“ | Povinný dotaz při session mimo baseline (§3.4); auto-branch z baseline při startu z main/master/test |

## 8. Další krok

Po schválení tohoto dokumentu uživatelem: **writing-plans** — rozpad na konkrétní úkoly (soubory, pořadí, verifikace), bez zahájení implementace před dokončením plánu.

---

## Self-review (provedeno při zápisu)

- **Placeholdery:** konkrétní názvy souborů manifestu a přesné stromy platformních složek stanoví implementační plán (záměrně otevřeno kvůli aktuálním formátům Cursor/Claude/Codex/Gemini v době implementace).
- **Konzistence:** profil B je sladěn s plnou validací a s mitigacemi nákladů (limity/agregace), ne s „všecho najednou bez řízení“; git workflow (§3) je navázán na životní cyklus a Superpowers worktrees.
- **Rozsah:** jeden implementační plán má smysl; pokud naroste sync tooling, první plán může končit MVP sync + jednou platformou a postupně rozšířit — rozhodnutí přenést do writing-plans pokud by byl plán přetížený.
- **Baseline větví:** přesný seznam (`main` vs `master` vs `test`) se uvádí v rules konkrétního repozitáře, aby agent nehadal výchozí merge base.
