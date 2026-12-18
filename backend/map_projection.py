"""Build the knowledge map in a worker without blocking other API requests."""
import ntpath


def _source(metadata):
    metadata = metadata or {}
    return ntpath.basename(metadata.get("source") or metadata.get("document_name") or "")


def project_map(data):
    import numpy as np
    from sklearn.cluster import KMeans
    from sklearn.decomposition import PCA

    embeddings = data["embeddings"]
    if not len(embeddings):
        return {"points": [], "clusters": [], "restricted": data.get("restricted", False)}
    vectors = np.asarray(embeddings)
    if vectors.ndim != 2 or not vectors.shape[1] or not np.isfinite(vectors).all():
        raise ValueError("The document index contains invalid embeddings.")

    # A centered matrix has at most n-1 dimensions. Identical vectors have
    # no variance and would otherwise cause invalid PCA ratios and empty groups.
    if len(vectors) == 1 or np.all(vectors == vectors[0]):
        X_3d = np.zeros((len(vectors), 3))
        labels = np.zeros(len(vectors), dtype=int)
    else:
        dimensions = min(3, len(vectors) - 1, vectors.shape[1])
        reduced = PCA(n_components=dimensions, random_state=42).fit_transform(vectors)
        X_3d = np.pad(reduced, ((0, 0), (0, 3 - dimensions)))
        # Bound the duplicate check to five unique rows without sorting the index.
        distinct = set()
        for row in vectors:
            distinct.add(row.tobytes())
            if len(distinct) == 5:
                break
        labels = KMeans(n_clusters=len(distinct), random_state=42).fit_predict(vectors)

    # Use the most represented source as a stable label. Opening the map
    # should not queue multiple model generations ahead of the user's chat.
    from collections import Counter
    clusters = []
    for i in sorted(set(labels.tolist())):
        indices = np.where(labels == i)[0]
        names = Counter(_source(data["metadatas"][idx]) for idx in indices)
        name = names.most_common(1)[0][0]
        clusters.append({"id": i, "count": len(indices),
                         "label": f"{i + 1} · {name[:32]}" if name else f"Topic {i + 1}"})

    points = []
    for i, meta in enumerate(data["metadatas"]):
        chunk_type = meta.get("chunk_type", "text") if meta else "text"
        points.append({
            "id": data["ids"][i],
            "x": float(X_3d[i, 0]),
            "y": float(X_3d[i, 1]),
            "z": float(X_3d[i, 2]),
            "cluster": int(labels[i]),
            "source": _source(meta),
            "text": data["documents"][i],
            "chunk_type": chunk_type,
        })

    return {"points": points, "clusters": clusters, "restricted": data.get("restricted", False)}
