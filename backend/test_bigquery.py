from google.cloud import bigquery


PROJECT_ID = "intern-task-483106"
DATASET_ID = "taskapp"
TABLE_ID = "tasks"


client = bigquery.Client(project=PROJECT_ID)

table_ref = f"{PROJECT_ID}.{DATASET_ID}.{TABLE_ID}"

query = f"""
SELECT *
FROM `{table_ref}`
"""

query_job = client.query(query)

rows = query_job.result()

print("Successfully connected to BigQuery!")
print(f"Table: {table_ref}")

for row in rows:
    print(dict(row))