import sys
sys.path.insert(0, '.')
modules = ['app.models', 'app.services.ats', 'app.services.safety', 'app.services.ai_builder', 'app.services.ai_command', 'app.services.cover_letter', 'app.services.import_parser', 'app.services.latex_export', 'app.services.pdf_export', 'app.services.agent', 'app.main']
for i, m in enumerate(modules):
    try:
        __import__(m)
        print('OK', m)
    except Exception as e:
        print('FAIL', m, repr(e))
        sys.exit(10 + i)
print('ALL_OK')
sys.exit(0)