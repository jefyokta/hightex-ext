export async function responseText(response: Response): Promise<string> {
    if (!response.ok || !response.body)
        throw Error(`Sumber referensi merespons HTTP ${response.status}.`);
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let length = 0;
    try {
        while (true) {
            const { done, value } = await reader.read();
            if (done)
                break;
            length += value.length;
            if (length > 500000)
                throw Error("Respons melebihi 500 KB. Unduh berkas dan gunakan impor BibTeX.");
            chunks.push(value);
        }
    }
    finally {
        await reader.cancel().catch(() => { });
    }
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.length;
    }
    return new TextDecoder().decode(bytes).trim();
}
