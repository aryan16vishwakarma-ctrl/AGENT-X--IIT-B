"""Persistent gateway records. Chain grants are read from the registry."""

from sqlalchemy import (
    Column,
    Integer,
    LargeBinary,
    MetaData,
    Table,
    Text,
    create_engine,
)

metadata = MetaData()


def table(name, *columns):
    return Table(name, metadata, *columns)


def key(name):
    return Column(name, Text, primary_key=True)


def text(name):
    return Column(name, Text)


agents = table(
    "agents",
    key("did"),
    text("owner"),
    Column("pub", Text, unique=True),
    Column("encrypted", LargeBinary),
    text("credential"),
    text("proof"),
    text("tx"),
)
challenges = table(
    "challenges",
    key("nonce"),
    text("payload"),
    Column("used", Integer, server_default="0"),
)
auth = table(
    "auth", key("nonce"), text("owner"), text("message"), Column("expiry", Integer)
)
sessions = table("sessions", key("token"), text("owner"), Column("expiry", Integer))
audit = table(
    "audit",
    key("id"),
    text("owner"),
    text("did"),
    text("resource"),
    text("decision"),
    Column("ts", Integer),
    text("receipt"),
)
reviews = table("reviews", key("id"), text("owner"), text("payload"), text("state"))
documents = table("documents", key("id"), text("title"), text("content"))
acknowledgements = table(
    "acknowledgements", key("request"), text("document"), text("agent")
)


def database(path):
    engine = create_engine("sqlite:///" + path.as_posix(), connect_args={"timeout": 15})
    metadata.create_all(engine)
    return engine
