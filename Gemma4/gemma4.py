import ollama

def use_gemma4():
    response = ollama.chat(model='gemma4:e2b', messages=[
        {'role': 'user', 'content': 'Comment tu vas !'}
    ])
    print(response['message']['content'])