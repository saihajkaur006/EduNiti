import json

from conftest import FakeEmbedder, FakeProvider, chat_answer


def test_index_is_built_with_embeddings_on_startup(make_client):
    embedder = FakeEmbedder()
    with make_client(embedder=embedder) as client:
        search = client.get("/health").json()["search"]
    # 7 colleges + 6 scholarships + 9 exams + 85 careers
    assert search["documents"] == 107
    assert search["with_embeddings"] == 107
    assert search["embedder"] == "fake/fake-embed"


def test_chat_answers_from_retrieved_sources_and_drops_made_up_ones(make_client):
    provider = FakeProvider([chat_answer(["scholarship:pragati-girls", "scholarship:made-up"])])
    with make_client([provider], embedder=FakeEmbedder()) as client:
        body = client.post("/chat", json={"question": "Is there a scholarship for girls in technical courses?"}).json()
    assert body["meta"]["search"] == "vector"
    assert "Pragati Scholarship for Girl Students" in provider.prompt_text()  # retrieved and given to the AI
    assert [s["id"] for s in body["sources"]] == ["scholarship:pragati-girls"]
    assert body["sources"][0]["url"] == "https://scholarships.gov.in"
    assert body["meta"]["dropped_ids"] == ["scholarship:made-up"]
    assert body["follow_up_questions"] == ["What are the deadlines?"]


def test_chat_falls_back_to_keyword_search_when_embeddings_fail(make_client):
    provider = FakeProvider([chat_answer(["exam:clat"])])
    with make_client([provider], embedder=FakeEmbedder(fail=True)) as client:
        assert client.get("/health").json()["search"]["with_embeddings"] == 0
        body = client.post("/chat", json={"question": "Which exam do I need for law (CLAT)?"}).json()
    assert body["meta"]["search"] == "keyword"
    assert [s["id"] for s in body["sources"]] == ["exam:clat"]


def test_chat_without_matches_does_not_call_the_ai(make_client):
    provider = FakeProvider([])
    with make_client([provider]) as client:
        body = client.post("/chat", json={"question": "zzzz qqqq xxxx"}).json()
    assert body["meta"]["search"] == "none"
    assert body["sources"] == []
    assert provider.calls == []


def test_chat_respects_the_state_filter(make_client):
    provider = FakeProvider([chat_answer()])
    with make_client([provider]) as client:
        client.post("/chat", json={"question": "government college courses", "state": "DL"})
    prompt = provider.prompt_text()
    assert "Baramulla" not in prompt and "Jammu" not in prompt


def test_chat_sends_history_and_language(make_client):
    provider = FakeProvider([chat_answer()])
    history = [{"role": "user", "content": "Tell me about CUET"},
               {"role": "assistant", "content": "CUET is an entrance exam."}]
    with make_client([provider]) as client:
        client.post("/chat", json={"question": "Which streams can take CUET exam?", "history": history,
                                   "language": "hi"})
    sent = provider.calls[0]
    assert sent[1] == history[0] and sent[2] == history[1]
    assert "Hindi" in sent[0]["content"]


def test_rebuilding_the_index_only_embeds_changed_texts(make_client):
    from app.services.search import rebuild_index
    embedder = FakeEmbedder()
    with make_client(embedder=embedder) as client:
        with client.app.state.db.SessionLocal() as session:
            calls_before = embedder.calls
            result = rebuild_index(session, embedder)
    assert result["changed"] == 0 and result["embedded"] == 0
    assert embedder.calls == calls_before


def test_embedder_paces_itself_and_waits_out_rate_limits():
    import httpx2
    import openai

    from app.llm.embeddings import OpenAICompatibleEmbedder

    now = [0.0]
    waits: list[float] = []

    def sleep(seconds):
        waits.append(seconds)
        now[0] += seconds

    class FakeEmbeddings:
        calls = 0

        def create(self, model, input, **kw):
            FakeEmbeddings.calls += 1
            if FakeEmbeddings.calls == 2:  # the provider says "slow down" once
                request = httpx2.Request("POST", "http://x")
                response = httpx2.Response(429, request=request)
                raise openai.RateLimitError("Please retry in 7s.", response=response, body=None)
            return type("R", (), {"data": [type("D", (), {"embedding": [0.0] * 4})() for _ in input]})()

    emb = OpenAICompatibleEmbedder(name="t", model="m", base_url="http://x", api_key="k", dim=4,
                                   per_minute=10, sleep=sleep, clock=lambda: now[0])
    emb._client = type("C", (), {"embeddings": FakeEmbeddings()})()
    vectors = emb.embed([f"text {i}" for i in range(25)])
    assert len(vectors) == 25
    assert 8.0 in waits  # waited what the provider asked, plus a second
    assert now[0] >= 120  # 25 texts at 10 a minute needs at least two more minutes


def test_large_reindex_is_embedded_in_small_committed_batches(make_client):
    from app.models import Document
    from app.services.search import embed_missing, rebuild_index

    embedder = FakeEmbedder()
    with make_client(embedder=None) as client:  # start with no vectors at all
        factory = client.app.state.db.SessionLocal
        with factory() as s:
            rebuild_index(s, embedder, embed_limit=10)  # too many to embed now
            s.commit()
            assert s.query(Document).filter(Document.embedding.is_(None)).count() == 107
        progress = []
        assert embed_missing(factory, embedder, batch=40, progress=progress.append) == 107
        assert progress == [40, 80, 107]
        with factory() as s:
            assert s.query(Document).filter(Document.embedding.is_(None)).count() == 0


def test_a_named_city_brings_its_colleges_first(make_client):
    from app.services import search
    with make_client(embedder=FakeEmbedder()) as client:
        with client.app.state.db.SessionLocal() as s:
            assert search.places_in(s, "Best government college in baramulla?") == ["baramulla"]
            docs, method = search.search(s, "government college in Baramulla", FakeEmbedder())
    assert method == "vector"
    assert docs[0].kind == "college" and "Baramulla" in docs[0].text


def test_a_question_never_waits_for_an_embedding_rate_limit():
    import httpx2
    import openai
    import pytest

    from app.llm.client import ProviderError
    from app.llm.embeddings import OpenAICompatibleEmbedder

    now = [0.0]
    waits: list[float] = []

    class OutOfQuota:
        calls = 0

        def create(self, model, input, **kw):
            OutOfQuota.calls += 1
            request = httpx2.Request("POST", "http://x")
            raise openai.RateLimitError("Quota exceeded. Please retry in 50s.",
                                        response=httpx2.Response(429, request=request), body=None)

    emb = OpenAICompatibleEmbedder(name="t", model="m", base_url="http://x", api_key="k", dim=4,
                                   per_minute=10, sleep=waits.append, clock=lambda: now[0])
    emb._quick = type("C", (), {"embeddings": OutOfQuota()})()
    with pytest.raises(ProviderError):
        emb.embed_query("engineering colleges")
    with pytest.raises(ProviderError):  # the next question does not even try for a while
        emb.embed_query("medical colleges")
    assert waits == [] and OutOfQuota.calls == 1
    now[0] += 601
    with pytest.raises(ProviderError):
        emb.embed_query("law colleges")
    assert OutOfQuota.calls == 2  # tried again after the pause


def test_a_hindi_question_is_searched_in_english_when_keywords_find_nothing(make_client):
    provider = FakeProvider([json.dumps({"query": "law exam CLAT"}), chat_answer(["exam:clat"])])
    with make_client([provider], embedder=FakeEmbedder(fail=True)) as client:
        body = client.post("/chat", json={"question": "कानून की परीक्षा", "language": "hi"}).json()
    assert body["meta"]["search"] == "keyword"
    assert [s["id"] for s in body["sources"]] == ["exam:clat"]
    assert "कानून की परीक्षा" in provider.calls[0][-1]["content"]  # the AI was asked to put it in English
